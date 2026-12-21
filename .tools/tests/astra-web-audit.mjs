// CHROMIUM=/opt/pw-browsers/chromium node .tools/tests/astra-web-audit.mjs <out-dir> [only-size]
// A screenshot tour of Astra's out-of-ride web screens at four window sizes, with motion on.
// Playwright answers every request locally, as in astra-web.mjs. It reports layout problems
// (horizontal overflow, small tap targets, unlabelled controls) beside each shot, in <out-dir>/report.json.
// MOTION=1 saves frames part-way through Home's, the menu's and setup's transitions; CHALLENGES=1 visits every
// page under Challenges & events; EVAL='<expression>' prints its value on signed-in Home at each size.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { chromium } from "playwright";
import { astraHost } from "../../functions/_astrahost.js";
import { meAnswer, routeFitness, UID } from "./mocks/fitnessmock.mjs";

const out = process.argv[2] || "/tmp/astra-audit", only = process.argv[3];
const origin = "https://astra.inflite.ai";
const mime = { ".webmanifest": "application/manifest+json", ".png": "image/png", ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".webp": "image/webp" };
const env = { ASSETS: { async fetch(request) {
  const { pathname } = new URL(request.url);
  const file = pathname === "/fitness/astra/" ? pathname + "index.html" : pathname;
  if (!file.startsWith("/fitness/") || !mime[extname(file)]) return new Response(null, { status: 404 });
  const data = await readFile(new URL("../.." + file, import.meta.url));
  return new Response(data, { headers: { "Content-Type": mime[extname(file)] } });
} } };
const sizes = [[1440, 900], [1280, 800], [820, 1180], [390, 844]].filter(([w]) => !only || String(w) === only);
const report = [];
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ["--disable-webgl", "--host-resolver-rules=MAP * ~NOTFOUND"] });

async function open([width, height], { me = { signedIn: false }, failMe = false, holdMe = false, seed = true, motion = "no-preference" } = {}) {
  const phone = width < 600;
  const context = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone,
    reducedMotion: motion, locale: "en-GB", serviceWorkers: "block" });
  await context.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: { async writeText(t) { window.copied = t; } } }));
  const state = { me };
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === "/version") return route.fulfill({ json: { app: "astra", build: "fixture", min: null } });
    const result = await astraHost({ request: new Request(url), env }, url);
    return route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: Buffer.from(await result.arrayBuffer()) });
  });
  await routeFitness(context, origin, state);
  if (failMe) await context.route(u => new URL(u).pathname === "/api/fitness/me", r => r.abort());
  if (holdMe) await context.route(u => new URL(u).pathname === "/api/fitness/me", () => {});
  await context.route(origin + "/api/fitness/astra-licence", r => r.fulfill({ status: 400, json: { error: "Account unavailable" } }));
  const page = await context.newPage();
  page.errors = [];
  page.on("pageerror", e => page.errors.push(e.message));
  await page.goto(origin + "/");
  if (seed && me.signedIn) {
    await page.evaluate(async owner => {
      const { idb } = await import("/roof/idb.js");
      const { noteRide } = await import("/astra-home.js");
      await idb.put(["astra-preferences", owner], { last: { name: "Orchards & meadows", route: "orchard", dir: 1, at: Date.now() - 864e5 },
        favorites: [{ name: "Lake Alba", route: "lake", dir: 1 }, { name: "Col de la Fiamma", route: "pass", dir: 1 }] });
      await idb.put(["astra", owner], { records: {}, roads: [], distance: 48750, gain: 900, rides: 7, peaks: ["pass", "lake"], honours: ["First ascent"], weeks: { a: "pass", b: "lake" } });
      for (const [d, km, m] of [[1, 18.5, 45], [3, 32.1, 70], [6, 12.4, 28]]) await noteRide(idb, owner, { start: Date.now() - d * 864e5 }, { dist: km * 1000, secs: m * 60 });
    }, UID);
    await page.reload();
  }
  return { page, context, state };
}

async function shot(page, name) {
  await page.waitForTimeout(700);
  const facts = await page.evaluate(() => {
    const doc = document.documentElement, panel = document.querySelector("dialog[open]") || doc;
    const overflow = Math.max(doc.scrollWidth - doc.clientWidth, panel.scrollWidth - panel.clientWidth);
    const visible = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && r.bottom > 0 && r.top < innerHeight; };
    const root = document.querySelector("dialog[open]") || document.body;
    const small = [], unnamed = [];
    for (const el of root.querySelectorAll("button,a[href],[role=button],input:not([type=hidden]),select,summary")) {
      if (!visible(el) || el.closest("[inert]")) continue;
      const r = el.getBoundingClientRect();
      const label = (el.getAttribute("aria-label") || el.textContent || el.title || el.labels?.[0]?.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
      if ((r.height < 43.5 || r.width < 43.5) && !["INPUT", "SELECT"].includes(el.tagName) && !el.closest("svg,.al-map,.as-map,.maplibregl-map")) small.push(`${label || el.className}:${Math.round(r.width)}x${Math.round(r.height)}`);
      if (!label && !el.getAttribute("aria-labelledby")) unnamed.push(el.tagName + "." + el.className);
    }
    return { overflow, small: [...new Set(small)].slice(0, 25), unnamed: unnamed.slice(0, 10) };
  });
  report.push({ name, ...facts, errors: page.errors.splice(0) });
  await page.screenshot({ path: join(out, name + ".png"), animations: "disabled" });
}
const btn = (root, name) => root.getByRole("button", { name, exact: true });
const dlg = (page, name) => page.getByRole("dialog", { name, exact: true });

async function tour(size) {
  const tag = size[0];
  // Signed out, error and loading.
  {
    const { page, context } = await open(size);
    await btn(page, "Create Astra account").waitFor();
    await shot(page, `signedout-${tag}`);
    await btn(page, "Sign in to Astra").click();
    await page.getByRole("dialog").waitFor();
    await shot(page, `signin-dialog-${tag}`);
    await page.keyboard.press("Escape");
    await btn(page, "Create Astra account").click();
    await shot(page, `signup-dialog-${tag}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
    await btn(page, "Sign in with phone").click().catch(() => {});
    await page.waitForTimeout(500);
    await shot(page, `phone-signin-${tag}`);
    await context.close();
  }
  {
    const { page, context } = await open(size, { failMe: true });
    await page.getByText("Couldn’t connect", { exact: false }).waitFor();
    await shot(page, `error-${tag}`);
    await context.close();
  }
  {
    const { page, context } = await open(size, { holdMe: true });
    await shot(page, `loading-${tag}`);
    await context.close();
  }
  // Signed in with InFlite, with local history.
  const { page, context } = await open(size, { me: meAnswer() });
  await btn(page, "Set up ride").waitFor();
  await page.locator(".aw-dashboard .aw-tally").waitFor().catch(() => {});
  await shot(page, `home-${tag}`);
  await btn(page, "Account menu").click();
  await shot(page, `menu-${tag}`);
  await page.keyboard.press("Escape");
  await btn(page, "Set up ride").click();
  const setup = dlg(page, "Set up ride");
  await btn(setup, "Start ride").waitFor();
  await shot(page, `setup-ride-${tag}`);
  for (const tab of ["Garage", "Devices", "Display"]) {
    await setup.getByRole("button", { name: tab, exact: true }).first().click();
    await shot(page, `setup-${tab.toLowerCase()}-${tag}`);
  }
  await setup.getByRole("button", { name: "Ride", exact: true }).first().click();
  for (const [label, name] of [[/Routes & GPX/, "routes"], [/Challenges/, "challenges"], [/Route options/, "route-options"], [/Guided setup/, "guided"]]) {
    const b = setup.getByRole("button", { name: label }).first();
    if (!await b.count()) { report.push({ name: `setup-${name}-${tag}`, missing: true }); continue; }
    await b.click();
    await shot(page, `setup-${name}-${tag}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    if (!await setup.isVisible()) { await btn(page, "Set up ride").click(); await btn(setup, "Start ride").waitFor(); }
    const back = setup.getByRole("button", { name: /^Back/ }).first();
    if (await back.isVisible().catch(() => false)) await back.click();
  }
  await btn(setup, "Close").click().catch(() => page.keyboard.press("Escape"));
  await setup.waitFor({ state: "hidden" }).catch(() => {});
  for (const [b, name] of [["Send route", "sendroute"], ["Companion", "companion"]]) {
    await btn(page, b).click();
    await page.locator("dialog[open]").waitFor().catch(() => {});
    await shot(page, `${name}-${tag}`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  // A short ride to the finish screen.
  await btn(page, "Set up ride").click();
  await btn(setup, "Start ride").click();
  const ride = page.locator("dialog.rr[open]");
  await btn(ride, "Pause").waitFor();
  await page.waitForFunction(() => /^00:(0[3-9]|[1-5]\d)$/.test(document.querySelector(".rh-cell[data-k=time] b")?.textContent || ""), null, { timeout: 30000 });
  await btn(ride, "Pause").click();
  await dlg(page, "Ride paused").waitFor();
  await shot(page, `paused-${tag}`);
  await btn(ride, "Finish").click();
  await dlg(page, "Finish ride").waitFor();
  await ride.getByRole("img", { name: /Route ridden in Astra/ }).waitFor();
  await shot(page, `finish-${tag}`);
  await btn(ride, "Save ride").click();
  await page.getByText("Ride saved to Fitness.", { exact: true }).waitFor().catch(() => {});
  await shot(page, `saved-${tag}`);
  await context.close();
}

if (process.env.MOTION) {
  // Frames part-way through the main transitions, to see the springs move.
  const { page, context } = await open([1280, 800], { me: meAnswer() });
  await btn(page, "Set up ride").waitFor();
  await page.reload();
  for (const t of [80, 200, 420]) { await page.waitForTimeout(t === 80 ? 80 : 120); await page.screenshot({ path: join(out, `motion-home-${t}.png`) }); }
  await page.waitForTimeout(800);
  await btn(page, "Account menu").click();
  await page.waitForTimeout(90);
  await page.screenshot({ path: join(out, "motion-menu-90.png") });
  await page.keyboard.press("Escape");
  await btn(page, "Set up ride").click();
  await page.waitForTimeout(120);
  await page.screenshot({ path: join(out, "motion-setup-120.png") });
  const setup = dlg(page, "Set up ride");
  await btn(setup, "Start ride").waitFor();
  await page.waitForTimeout(800);
  console.log("pill", await page.evaluate(() => { const n = document.querySelector(".as-nav"); return [n.className, n.style.cssText]; }));
  await setup.getByRole("button", { name: "Display", exact: true }).first().click();
  await page.waitForTimeout(110);
  await page.screenshot({ path: join(out, "motion-pill-110.png") });
  console.log("garage tabs", await page.evaluate(() => [...document.querySelectorAll(".as-garage-tabs")].map(e=>e.className+"|"+e.dataset.pill)));
  await context.close(); await browser.close(); process.exit(0);
}
if (process.env.CHALLENGES) {
  // Every page under Challenges & events, then each pathway's own page.
  for (const size of sizes) {
    const { page, context } = await open(size, { me: meAnswer() });
    await btn(page, "Set up ride").click();
    const setup = dlg(page, "Set up ride");
    await btn(setup, "Start ride").waitFor();
    for (const name of ["Expedition", "Explore", "Career", "Grand Tour", "Climbs", "Tours", "Passport", "Events"]) {
      const open = setup.getByRole("button", { name: /Challenges/ }).first();
      if (await open.getAttribute("aria-expanded") !== "true") await open.click().catch(() => {});
      const b = setup.getByRole("button", { name, exact: true }).first();
      if (!await b.isVisible().catch(() => false)) { report.push({ name: `ch-${name}-${size[0]}`, missing: true }); continue; }
      await b.click();
      await shot(page, `ch-${name.toLowerCase().replace(/ /g, "-")}-${size[0]}`);
      const back = setup.getByRole("button", { name: /^(Back|Done|Close)/ }).first();
      if (await back.isVisible().catch(() => false)) await back.click().catch(() => {});
      else await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      if (!await setup.isVisible()) { await btn(page, "Set up ride").click(); await btn(setup, "Start ride").waitFor(); }
    }
    await context.close();
  }
  await browser.close();
  for (const r of report) console.log(r.name, JSON.stringify({ ...r, name: undefined }));
  process.exit(0);
}
if (process.env.EVAL) {
  for (const size of sizes) {
    const { page, context } = await open(size, { me: meAnswer() });
    await page.locator(".aw-dashboard .aw-tally").waitFor();
    await page.waitForTimeout(1200);
    console.log(size[0], JSON.stringify(await page.evaluate(process.env.EVAL)));
    await context.close();
  }
  await browser.close();
  process.exit(0);
}
for (const size of sizes) {
  try { await tour(size); } catch (e) { report.push({ name: "tour-" + size[0], failed: String(e.message).split("\n")[0] }); }
}
await browser.close();
await writeFile(join(out, "report.json"), JSON.stringify(report, null, 1));
for (const r of report) console.log(r.name, r.failed || r.missing ? JSON.stringify(r) : `overflow=${r.overflow} small=${r.small.length} unnamed=${r.unnamed.length} errors=${r.errors.length}`);
