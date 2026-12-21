// Screenshots of Fitness Max (12) for review: every screen, phone and computer, dark and light, on a year of made-up
// riding with power (a rider whose fitness builds through the year), recent rides readable second by second, and a
// club (its feed, clubs and events).
//   SHOTS=dir node .tools/tests/fx-max-shots.mjs        (THEMES=dark,light  SIZES=phone,desktop  SCREENS=today,lab,...)
//   ROOF=1 draws them as InFlite's Fitness module, on the framework's kit page (roofkit/serve.mjs, the inflite repo beside)
import { chromium } from "playwright";
import { existsSync, mkdirSync } from "node:fs";
import { routeFitness, meAnswer } from "./mocks/fitnessmock.mjs";
import { writeFit } from "../../fitness/fit.js";
import { startOfDay, addDays, mondayOf } from "../../fitness/workouts.js";

const out = process.env.SHOTS || "/tmp/fx-max";
mkdirSync(out, { recursive: true });
const ROOF = !!process.env.ROOF;
const kitServe = ROOF ? await import("./roofkit/serve.mjs") : null;
const base = ROOF ? kitServe.KIT : "https://fitness.localhost";
const SEC = { today: "today", training: "training", lab: "progress", routes: "routes", feed: "feed", you: "activities" };
const DAY = 86400000;

// ---- a year of riding ----
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const today = startOfDay(Date.now());
const KINDS = {
  endurance: { mins: [75, 120], iF: 0.68, zones: [0.18, 0.62, 0.14, 0.04, 0.01, 0.005, 0.005], name: "Endurance ride", hard: [] },
  long: { mins: [180, 260], iF: 0.7, zones: [0.16, 0.6, 0.15, 0.06, 0.02, 0.006, 0.004], name: "Long ride", hard: [3600, 1800, 1200] },
  threshold: { mins: [70, 95], iF: 0.84, zones: [0.2, 0.3, 0.1, 0.32, 0.06, 0.015, 0.005], name: "Threshold 2×20", hard: [1200, 600, 1800] },
  vo2: { mins: [60, 80], iF: 0.8, zones: [0.28, 0.36, 0.06, 0.06, 0.18, 0.05, 0.01], name: "VO₂ max 5×4", hard: [300, 120, 60] },
  sprint: { mins: [60, 75], iF: 0.7, zones: [0.3, 0.48, 0.08, 0.04, 0.04, 0.04, 0.02], name: "Sprints", hard: [5, 15, 30] },
  recovery: { mins: [40, 55], iF: 0.55, zones: [0.7, 0.3, 0, 0, 0, 0, 0], name: "Recovery spin", hard: [] },
  race: { mins: [80, 110], iF: 0.9, zones: [0.18, 0.24, 0.16, 0.2, 0.12, 0.07, 0.03], name: "Chain gang", hard: [60, 120, 300, 5, 15, 30, 600] },
};
const WEEK = ["recovery", "vo2", "endurance", "threshold", null, "long", "endurance"];
const PLACES = ["Cheddar Gorge loop", "Mendips", "Severn Bridge out-and-back", "Chew Valley", "Cotswold edge", "Bath two tunnels"];
const acts = [];
for (let i = 364; i >= (process.env.DONE_TODAY ? 0 : 1); i--) {  // (DONE_TODAY=1: a ride today, so Today shows it done)
  const d = addDays(today, -i), dow = (new Date(d).getDay() + 6) % 7, wk = Math.floor(i / 7);
  if (i && wk % 4 === 0 && rnd() < 0.35) continue;          // (lighter weeks)
  if (i > 300 && rnd() < 0.45) continue;               // (a slow start to the year)
  let kind = WEEK[dow];
  if (!kind) continue;
  if (kind === "vo2" && wk % 3 === 1) kind = "sprint";
  if (kind === "threshold" && dow === 3 && wk % 5 === 2) kind = "race";
  if (i && rnd() < 0.08) continue;
  const K = KINDS[kind], prog = (364 - i) / 364;
  const cp = 238 + 34 * prog + (rnd() - 0.5) * 4, wPrime = 17500 + 2500 * prog, pmax = 1020 + 80 * prog;
  const P = (t) => (t <= 1800 ? cp + wPrime / (t + wPrime / (pmax - cp)) : cp + wPrime / (1800 + wPrime / (pmax - cp)) - 9 * Math.log(t / 1800));
  const curve = {};
  for (const t of [5, 15, 30, 60, 120, 300, 600, 1200, 1800, 3600]) {
    const all = K.hard.includes(t) ? 0.95 + rnd() * 0.05 : 0.7 + rnd() * 0.1 - (t < 120 ? 0.1 : 0);
    curve[t] = Math.round(P(t) * Math.min(1, all));
  }
  const mins = K.mins[0] + rnd() * (K.mins[1] - K.mins[0]), moving = Math.round(mins * 60), ftp = Math.round(cp * 0.96);
  const iF = K.iF + (rnd() - 0.5) * 0.04, np = Math.round(ftp * iF), avgPwr = Math.round(np * 0.92);
  const hrBase = 128 + iF * 30 - prog * 6;
  const zones = K.zones.map((z) => Math.round(z * moving));
  const spd = 7.2 + iF * 2.4 + rnd() * 0.6, outside = kind === "long" || kind === "endurance" || kind === "race";
  acts.push({
    id: "m" + i, start: d + (dow >= 5 ? 8.5 : 6.5) * 3600e3, sport: "ride", name: outside && rnd() < 0.7 ? PLACES[Math.floor(rnd() * PLACES.length)] : K.name,
    device: "Wahoo ELEMNT BOLT", type: "fit", file: `m${i}.fit`, gz: false, kind,
    sum: { secs: moving + 300, moving, dist: Math.round(moving * spd), ascent: Math.round(moving * spd / 1000 * (outside ? 11 : 0)), ftp, lthr: 162, kind: "power",
      avgPwr, maxPwr: curve[5] + 40, np, iF: Math.round(iF * 1000) / 1000, tss: Math.round((moving / 3600) * iF * iF * 100), kj: Math.round(avgPwr * moving / 1000),
      curve, zones, avgHr: Math.round(hrBase), maxHr: Math.round(hrBase + 25), avgCad: 88, avgSpd: spd, kcal: Math.round(avgPwr * moving / 1000),
      drift: kind === "long" || kind === "endurance" ? Math.round((6.5 - prog * 3.5 + rnd() * 1.5) * 10) / 10 : undefined },
  });
}
acts.sort((a, b) => b.start - a.start);

// A recent ride second by second: warm up, the session's efforts, the way home; over rolling hills
function fileOf(a) {
  const n = a.sum.moving, t0 = Math.round(a.start / 1000), ftp = a.sum.ftp, recs = [];
  const efforts = a.kind === "vo2" ? [[900, 240], [1380, 240], [1860, 240], [2340, 240], [2820, 240]] : a.kind === "threshold" ? [[900, 1200], [2400, 1200]]
    : a.kind === "race" ? Array.from({ length: 9 }, (_, k) => [600 + k * 520, 45 + (k % 3) * 40]) : a.kind === "long" ? [[n - 2400, 600], [n - 1100, 300]] : [];
  let dist = 0, alt = 60;
  for (let i = 0; i < n; i++) {
    let p = ftp * (a.kind === "recovery" ? 0.5 : 0.68) + Math.sin(i / 37) * 18 + (rnd() - 0.5) * 30;
    for (const [at, len] of efforts) if (i >= at && i < at + len) p = ftp * (len <= 120 ? 1.45 : len <= 300 ? 1.15 : len <= 600 ? 1.08 : 0.98) + (rnd() - 0.5) * 20;
    const climb = Math.sin(i / 600) * 0.5 + Math.sin(i / 173) * 0.25;
    alt = Math.max(5, alt + climb * 0.6);
    const spd = Math.max(3, 9.5 - climb * 4 + (p - ftp * 0.7) / 60);
    dist += spd;
    const hr = 112 + (p / ftp) * 42 + i / n * 9 + Math.sin(i / 90) * 2;
    const ang = (dist / (n * 8)) * Math.PI * 2;
    recs.push(["record", { timestamp: t0 + i, lat: 51.35 + 0.08 * Math.sin(ang), lon: -2.62 + 0.13 * Math.cos(ang) + 0.02 * Math.sin(ang * 3), altitude: Math.round(alt * 10) / 10, heartRate: Math.round(hr), cadence: 88, distance: Math.round(dist), speed: spd, power: Math.max(0, Math.round(p)) }]);
  }
  return Buffer.from(writeFit([["fileId", { type: 4, manufacturer: 32, product: 31, serial: 4242, created: t0 }],
    ["deviceInfo", { timestamp: t0, deviceIndex: 0, manufacturer: 32, product: 31, productName: "ELEMNT BOLT" }],
    ...recs, ["session", { timestamp: t0 + n - 1, startTime: t0, sport: 2, subSport: 7, elapsed: n, timer: n }]]));
}

function account() {
  const m = meAnswer(Date.now(), { name: "Sam Taylor" });
  m.acts = acts;
  m.handle = "sam";
  m.data.profile = { ...m.data.profile, ftp: 262, weight: 71, lthr: 162, maxHr: 186, set: ["ftp", "weight", "lthr", "maxHr"], ftpLog: [[addDays(today, -120), 248, 1], [addDays(today, -40), 262, 1]] };
  m.data.rhythm = { days: [60, 75, 60, 75, 0, 210, 90], run: false, swim: false, lean: "balanced", mode: "build", start: mondayOf(addDays(today, -70)), at: addDays(today, -70) };
  m.data.swaps = {};
  m.data.feel = process.env.NOFEEL ? {} : { [today]: { sleep: 2, legs: 1, mood: 2 } };
  m.data.prefs = { ...m.data.prefs, onboarded: true, maps: "tap", goal: { kind: "wkg", value: 4.0 } };
  m.offers = []; m.times = [];
  return m;
}
const STANDINGS = [["Alex Morgan", "alex", 1312], ["Sam Taylor", "sam", 1188], ["Priya Shah", "priya", 1104], ["Jonny Okafor", "jonny", 962], ["Megan Hart", "megan", 811], ["Tom Reilly", "tom", 645], ["Chloe Evans", "chloe", 503], ["Ben Ward", "ben", 377]];

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const sizes = [["phone", 390, 844], ["desktop", 1440, 960]].filter(([l]) => (process.env.SIZES || "phone,desktop").split(",").includes(l));
const screens = (process.env.SCREENS || "today,training,lab,routes,feed,you,dive").split(",");
for (const [label, width, height] of sizes) for (const theme of (process.env.THEMES || "dark").split(",")) {
  const ctx = await browser.newContext({ viewport: { width, height }, colorScheme: theme, locale: "en-GB", timezoneId: "Europe/London", isMobile: width < 700, hasTouch: width < 700, serviceWorkers: "block", reducedMotion: "reduce", deviceScaleFactor: Number(process.env.DPR || 1) });
  await ctx.addInitScript(() => { localStorage.setItem("fitness:welcomed", "true"); localStorage.setItem("fitness:asked", String(new Date().setHours(0, 0, 0, 0))); });
  if (ROOF) await kitServe.serveKit(ctx, { main: new URL("../../", import.meta.url).pathname, ifl: new URL("../../../inflite/", import.meta.url).pathname });
  else await ctx.route("**/*", (r) => {
    const { pathname, origin } = new URL(r.request().url());
    const path = new URL("../../fitness/" + (pathname === "/" ? "index.html" : pathname.slice(1)), import.meta.url).pathname;
    if (pathname === "/version") return r.fulfill({ json: { build: null } });
    return origin === base && existsSync(path) ? r.fulfill({ path }) : r.fulfill({ status: 404, body: "missing" });
  });
  await routeFitness(ctx, base, { me: account() });
  await ctx.route(base + "/api/session", (r) => r.fulfill({ json: { signedIn: true, user: { id: "u-kit-0001", name: "Sam Taylor" } } }));
  await ctx.route(base + "/api/fitness/acts/*", (r) => {
    const id = new URL(r.request().url()).pathname.split("/").pop(), a = acts.find((x) => x.id === id);
    return a ? r.fulfill({ status: 200, contentType: "application/octet-stream", body: fileOf(a) }) : r.fulfill({ status: 404, json: { error: "Not found" } });
  });
  await ctx.route(base + "/api/fitness/social", (r) => {
    const b = JSON.parse(r.request().postData() || "{}");
    if (b.op === "board") return r.fulfill({ json: { month: "2026-12", standings: STANDINGS.map(([name, handle, km], i) => ({ name, handle, id: "p" + i, metres: km * 1000 })) } });
    return r.fulfill({ json: { me: { id: "p1", name: "Sam Taylor", handle: "sam", notices: false }, clubs: [{ id: "c1", name: "Bristol Road Club", joined: true, mine: false, sport: "ride", members: 48, goal: 1500, month: "2026-12" }], events: [], posts: [], people: [], more: false } });
  });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("pageerror", e.message));
  p.on("console", (m) => { if (m.type() === "error") console.log("console", m.text().slice(0, 200)); });
  if (ROOF) {
    await p.goto(`${base}/?module=/fitness/roof/fitness.js&apps=weather,fitness`);
    await p.waitForFunction(() => !!window.kit?.ready, null, { timeout: 15000 });
    await p.evaluate(() => window.kit.F.nav.go("/fitness/#today"));
  } else await p.goto(base + "/#today");
  await p.waitForSelector(".mx-screen", { timeout: 20000 }).catch(() => console.log("no mx-screen"));
  await p.waitForTimeout(1500);
  for (const sc of screens) {
    const tag = `${label}-${theme}-${sc}`;
    if (ROOF && sc === "dive") continue;
    if (ROOF) {
      await p.locator(`[data-destination=${SEC[sc]}]`).first().click();
      await p.waitForTimeout(sc === "lab" ? 2600 : 1800);
      await p.evaluate(() => scrollTo(0, 0));
      await p.screenshot({ path: `${out}/${tag}.png` });
      if (process.env.FULL !== "0") await p.screenshot({ path: `${out}/${tag}-full.png`, fullPage: true });
      // (PART=selector: that part of the screen alone, as well)
      if (process.env.EVAL) console.log(tag, await p.evaluate(process.env.EVAL).catch((e) => e.message));
      if (process.env.PART) await p.locator(process.env.PART).first().screenshot({ path: `${out}/${tag}-part.png` }).catch((e) => console.log(tag, e.message.split("\n")[0]));
      continue;
    }
    if (sc === "dive") {
      await p.evaluate(() => { location.hash = "#you"; });
      await p.waitForTimeout(800);
      await p.locator(".mx-acts .mx-row").first().click().catch((e) => console.log(tag, e.message.split("\n")[0]));
      await p.waitForSelector(".mx-verdict", { timeout: 15000 }).catch(() => console.log(tag, "no verdict"));
      await p.waitForTimeout(800);
      await p.screenshot({ path: `${out}/${tag}.png` });
      await p.keyboard.press("Escape");
      continue;
    }
    await p.evaluate((h) => { location.hash = "#" + h; }, sc);
    await p.waitForTimeout(sc === "lab" ? 2200 : 1400);
    await p.evaluate(() => scrollTo(0, 0));
    await p.screenshot({ path: `${out}/${tag}.png` });
    if (process.env.FULL !== "0") await p.screenshot({ path: `${out}/${tag}-full.png`, fullPage: true });
    if (process.env.EVAL) console.log(tag, await p.evaluate(process.env.EVAL).catch((e) => e.message));
    if (process.env.PART) await p.locator(process.env.PART).first().screenshot({ path: `${out}/${tag}-part.png` }).catch((e) => console.log(tag, e.message.split("\n")[0]));
  }
  await ctx.close();
}
await browser.close();
console.log("shots in", out);
