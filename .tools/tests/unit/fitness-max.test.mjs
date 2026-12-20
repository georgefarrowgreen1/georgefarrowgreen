// Fitness Max's analysis (fitness/max-model.js): the power-duration model, the rider profile, training load and its
// warnings, intensity distribution, efficiency, goals, records, readiness and a ride second by second.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as X from "../../../fitness/max-model.js";

const DAY = 86400000;
const today = new Date(2026, 11, 20).setHours(0, 0, 0, 0);
const day = (n) => new Date(today + n * DAY + 3 * 3600e3).setHours(0, 0, 0, 0);
// a rider with CP 280 W, W′ 20 kJ, 1100 W peak, as Morton's model has them
const truth = (t) => 280 + 20000 / (t + 20000 / (1100 - 280));
const curveOf = (f) => Object.fromEntries(X.DURATIONS.map((t) => [t, Math.round(f(t))]));

test("the power model finds CP, W′ and peak power from a rider's best efforts", () => {
  const curve = curveOf(truth);
  curve[3600] = 262;
  const m = X.powerModel(curve, { weight: 70 });
  assert.ok(Math.abs(m.cp - 280) <= 6, `CP ${m.cp}`);
  assert.ok(Math.abs(m.wPrime - 20000) <= 3500, `W′ ${m.wPrime}`);
  assert.ok(m.pmax >= 900, `Pmax ${m.pmax}`);
  assert.ok(Math.abs(m.mftp - 262) <= 3, `mFTP ${m.mftp} follows the best hour`);
  assert.ok(m.mftp < m.cp);
  assert.ok(m.power(5) > m.power(60) && m.power(60) > m.power(300) && m.power(1200) > m.power(3600), "the curve falls with time");
  assert.ok(m.tte >= 3000, `held for ${m.tte}s`);
  assert.equal(m.wkg, Math.round((m.mftp / 70) * 100) / 100);
  assert.equal(X.powerModel({ 5: 900, 60: 500 }), null, "nothing between 2 and 20 minutes: no model");
});

test("the profile says what kind of rider, and what holds them back", () => {
  const sprinter = X.phenotype({ 5: 1500, 60: 650, 300: 330, 3600: 250 }, 75);
  assert.equal(sprinter.type, "Sprinter");
  assert.equal(sprinter.limiter.key, "threshold");
  assert.match(sprinter.advice, /20 min/);
  const climber = X.phenotype({ 5: 800, 60: 450, 300: 360, 3600: 320 }, 62);
  assert.equal(climber.type, "Climber");
  const tt = X.phenotype({ 5: 900, 60: 500, 300: 400, 3600: 360 }, 80);
  assert.equal(tt.type, "Time-trialist");
  for (const s of climber.scores) assert.ok(s.score >= 0 && s.score <= 100 && typeof s.rank === "string");
  assert.equal(X.phenotype({ 5: 900 }, null), null, "no weight, no W/kg");
});

test("training load: fitness, fatigue, form, a forecast and the warning lights", () => {
  const daily = {};
  for (let i = -90; i <= 0; i++) daily[day(i)] = i % 7 === 0 ? 0 : 70;
  const s = X.loadSeries(daily, day(-90), today);
  assert.equal(s.at(-1).day, today);
  assert.ok(s.at(-1).ctl > 40 && s.at(-1).ctl < 70);
  const sig = X.loadSignals(s);
  assert.ok(Math.abs(sig.ramp) < 3, "steady training, a flat ramp");
  assert.equal(sig.acwrTone, "good");
  // a taper: nothing planned for two weeks, form rises
  const ahead = X.forecast(s, {}, 14);
  assert.equal(ahead.length, 14);
  assert.ok(ahead.at(-1).tsb > s.at(-1).tsb + 10);
  assert.equal(X.peakForm(ahead).day, ahead.at(-1).day);
  // a spike: three huge days
  const spiked = { ...daily, [day(-2)]: 300, [day(-1)]: 300, [day(0)]: 300 };
  const sig2 = X.loadSignals(X.loadSeries(spiked, day(-90), today));
  assert.ok(sig2.acwr > 1.3);
  assert.notEqual(sig2.acwrTone, "good");
});

test("intensity distribution folds seven zones into three and names the model", () => {
  const acts = (z) => [{ start: today, sport: "ride", sum: { zones: z } }];
  assert.equal(X.intensity(acts([3000, 5000, 300, 200, 500, 200, 50])).model, "Polarised");
  assert.equal(X.intensity(acts([2000, 4000, 1500, 600, 200, 50, 10])).model, "Pyramidal");
  assert.equal(X.intensity(acts([500, 1500, 2500, 1500, 200, 50, 0])).model, "Threshold");
  assert.equal(X.intensity(acts([5000, 4000, 100, 50, 10, 0, 0])).model, "Base");
  const d = X.intensity(acts([3000, 5000, 300, 200, 500, 200, 50]));
  assert.ok(Math.abs(d.three.reduce((a, b) => a + b, 0) - 1) < 1e-9);
  assert.ok(d.pi > 2);
  assert.equal(X.intensity([]), null);
});

test("efficiency rises when the same heart rate brings more watts", () => {
  const acts = [];
  for (let i = 0; i < 12; i++) acts.push({ id: "e" + i, start: day(-80 + i * 7), sport: "ride", sum: { moving: 5400, avgHr: 140, np: 190 + i * 2, iF: 0.7, drift: 3 } });
  const e = X.efficiency(acts, today);
  assert.equal(e.pts.length, 12);
  assert.ok(e.change > 0.03, `change ${e.change}`);
  const ins = X.insights({ acts, today, eff: e });
  assert.ok(ins.some((x) => x.kind === "engine" && x.tone === "good"));
});

test("records, goals and a rider's modelled FTP over time", () => {
  const acts = [];
  for (let i = 0; i < 26; i++) {
    const k = 1 + i * 0.006;
    acts.push({ id: "r" + i, start: day(-175 + i * 7), sport: "ride", name: "Ride " + i, sum: { tss: 80, moving: 5400, curve: curveOf((t) => truth(t) * k) } });
  }
  const rec = X.newRecords(acts, today, 14);
  assert.ok(rec.length >= 5, "the latest ride beats every length");
  assert.ok(rec[0].gain > 0 && rec[0].before > 0);
  const hist = X.ftpHistory(acts, today, 16);
  assert.equal(hist.length, 16);
  assert.ok(hist.at(-1).mftp > hist[4].mftp, "the model's FTP climbs");
  const eta = X.goalEta(hist, hist.at(-1).mftp + 15, today);
  assert.ok(eta.rate > 0 && eta.date > today, "a date ahead for a target above");
  assert.equal(X.goalEta(hist, 100, today).already, true);
});

test("readiness weighs form, how you feel and last night", () => {
  const fresh = X.readiness({ tsb: 10, feel: { sleep: 2, legs: 2, mood: 2 } });
  const cooked = X.readiness({ tsb: -35, feel: { sleep: 0, legs: 0, mood: 1 }, night: { hrv: 30, lo: 40, hi: 60, sleep: 5 * 3600 } });
  assert.ok(fresh.score >= 75 && fresh.word === "Primed");
  assert.ok(cooked.score < 35 && cooked.word === "Recover");
  assert.ok(cooked.parts.some((p) => p.key === "hrv" && p.said === "Below usual"));
});

test("a ride second by second: W′ balance, matches, fatigue resistance and decoupling", () => {
  const pwr = new Array(3600).fill(200);
  for (const at of [600, 1500, 2400]) for (let i = 0; i < 60; i++) pwr[at + i] = 480;
  const w = X.wPrimeBalance(pwr, 280, 20000);
  assert.equal(w.matches.length, 3);
  assert.ok(w.min < 20000 * 0.5 && w.min > 0);
  assert.ok(w.bal[3599] > 19000, "recovered by the end");
  const fr = X.fatigueResistance(pwr, [0, 300, 600]);
  assert.equal(fr[0].best[60], 480);
  assert.ok(fr.length >= 2);
  const hr = pwr.map((_, i) => 130 + i / 120);
  assert.ok(X.decoupling(new Array(3600).fill(200), hr) > 5, "heart rate climbs at the same power: decoupled");
  const v = X.rideVerdict({ iF: 0.72, moving: 3600, tss: 60 }, w, 280);
  assert.equal(v.kind, "Aerobic ride");
  assert.match(v.line, /3 matches burned/);
});

test("explore: a metric by week, two metrics together, the year's heatmap", () => {
  const acts = [];
  for (let i = 0; i < 60; i++) acts.push({ id: "x" + i, start: day(-i * 2), sport: "ride", sum: { tss: 50 + i, moving: 3600 + i * 60, dist: 30000, np: 200 + (i % 5), avgHr: 140, iF: 0.7 } });
  const s = X.series(acts, "tss", { by: "week", n: 8, today });
  assert.equal(s.pts.length, 8);
  assert.ok(s.pts.at(-1).v > 0);
  assert.equal(s.metric.unit, "TSS");
  const sc = X.scatter(acts, "hours", "tss");
  assert.ok(sc.r > 0.99, "longer rides, more stress");
  const hm = X.heatmap(X.dailyStress(acts), today, 10);
  assert.ok(hm.length > 63 && hm.length <= 70);
  assert.equal(new Date(hm[0].day).getDay(), 1, "columns start on a Monday");
  assert.ok(X.streak(acts, today) <= 1);
  assert.ok(Math.abs(X.correlation([1, 2, 3], [2, 4, 6]) - 1) < 1e-9);
});

test("the roof's screens module (fitness/roof/maxview.js) is made from today's sources", async () => {
  const { maxBundleStale } = await import("../../maxbundle.mjs");
  assert.equal(await maxBundleStale(), false, "run node .tools/minify.mjs: fitness/roof/maxview.js is out of date");
});
