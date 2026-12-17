// CHROMIUM=/usr/bin/chromium ASTRA_WEB_SHOTS=/tmp/astra-web node .tools/tests/astra-web.mjs
// Exercise the dedicated host with its real asset allowlist and security headers.
// Playwright answers every HTTP request locally. No login, key or installer is real.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { gunzipSync } from "node:zlib";
import { chromium } from "playwright";
import { readFit } from "../../fitness/fit.js";
import { cleanAct } from "../../functions/_fitness.js";
import { allowsAstraApi, astraHost } from "../../functions/_astrahost.js";
import { meAnswer, routeFitness, UID } from "./mocks/fitnessmock.mjs";

const origin = "https://astra.inflite.ai", auth = "https://inflite.ai/auth/";
const licence = origin + "/api/fitness/astra-licence";
const key = "ASTRA-ABCD-1234-ABCD-1234-ABCD-1234-ABCD-1234", invalid = key.replace("ABCD", "FFFF");
const guest = { id: "astra-" + "fa".repeat(16), handle: "solo_rider" };
const password = "SyntheticPass-Only!";
const tokens = ["47".repeat(32), "58".repeat(32)];
const secrets = [key, invalid, password, ...tokens];
const mime = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".webp": "image/webp" };
const env = { ASSETS: { async fetch(request) {
  const { pathname } = new URL(request.url);
  const file = pathname === "/fitness/astra/" ? pathname + "index.html" : pathname;
  if (!file.startsWith("/fitness/") || !mime[extname(file)]) return new Response(null, { status: 404 });
  const data = await readFile(new URL("../.." + file, import.meta.url));
  return new Response(data, { headers: { "Content-Type": mime[extname(file)] } });
} } };

let browser;
before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM,
    args: ["--disable-webgl", "--host-resolver-rules=MAP * ~NOTFOUND"],
  });
});
after(async () => browser?.close());

async function open(t, width, { uploads = 0 } = {}) {
  const phone = width < 600;
  const context = await browser.newContext({
    viewport: { width, height: phone ? 760 : 900 }, isMobile: phone, hasTouch: phone,
    reducedMotion: "reduce", locale: "en-GB", serviceWorkers: "block",
  });
  const errors = [], checks = [];
  const state = { me: { signedIn: false } };
  // An existing InFlite cookie must never accompany separate Astra credentials.
  await context.addCookies([{ url: origin + "/", name: "fixture", value: "present", httpOnly: true }]);
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(state.puts, [], "Opening Astra must not change a Fitness profile");
    assert.equal(state.uploads.length, uploads, "Only explicitly saved rides may be uploaded");
  });
  context.on("request", req => {
    for (const code of secrets) {
      if (req.url().includes(code) || (req.url() !== licence && req.postData()?.includes(code))) {
        errors.push("Astra credentials leaked outside the login API");
      }
    }
  });
  await context.routeWebSocket("**/*", socket => {
    errors.push("Unexpected websocket while opening setup");
    socket.close();
  });
  await context.route("**/*", async route => {
    const request = route.request(), url = new URL(request.url());
    if (url.origin + url.pathname === auth) return route.fulfill({ contentType: "text/html", body: "<title>Test sign in</title>" });
    if (url.origin !== origin) {
      errors.push("Unexpected external request to " + url.origin);
      return route.abort();
    }
    if (url.pathname === "/version") return route.fulfill({ json: { app: "astra", build: "fixture", min: null } });
    const result = await astraHost({ request: new Request(url), env }, url);
    if (!result.ok && url.pathname !== "/favicon.ico") errors.push("Asset unavailable " + url.pathname);
    return route.fulfill({ status: result.status, headers: Object.fromEntries(result.headers), body: Buffer.from(await result.arrayBuffer()) });
  });
  await routeFitness(context, origin, state);
  let registered = false, session, garage = { revision: 0, setup: null };
  await context.route(licence, async route => {
    const req = route.request(), headers = await req.allHeaders();
    const reject = status => route.fulfill({ status, json: { error: "Account unavailable" } });
    if (state.me.signedIn || req.method() !== "POST" || !headers["content-type"]?.includes("application/json") ||
        headers.cookie || headers["x-inflite-route-owner"]) {
      errors.push("Unexpected or mixed account credentials");
      return reject(403);
    }
    const body = req.postDataJSON();
    checks.push(body.action);
    if (body.action === "signup" || body.action === "signin") {
      const signup = body.action === "signup";
      if (body.handle !== guest.handle || body.password !== password) return reject(401);
      if (signup ? registered || body.key !== key : !registered || "key" in body) return reject(400);
      registered = true;
      session = tokens[signup ? 0 : 1];
      return route.fulfill({ json: { ...guest, token: session } });
    }
    if (!session || body.token !== session) return reject(401);
    if (body.action === "me") return route.fulfill({ json: guest });
    if (body.action === "logout") {
      session = null;
      return route.fulfill({ json: { ok: true } });
    }
    if (body.action === "setup" && body.owner === guest.id) {
      if (body.value) {
        if (body.value.revision !== garage.revision) return reject(409);
        garage = { setup: body.value.setup, revision: garage.revision + 1 };
      }
      return route.fulfill({ json: garage });
    }
    errors.push("Unexpected Astra operation or cloud garage owner");
    return reject(400);
  });
  await context.route(origin + "/api/**", route => {
    const req = route.request(), url = new URL(req.url());
    const separate = !state.me.signedIn && !["/api/fitness/me", "/api/fitness/astra-licence"].includes(url.pathname);
    if (separate || !allowsAstraApi({ url: req.url(), method: req.method() }) || (url.pathname.endsWith("/astra-licence") && url.search)) {
      errors.push("Unexpected API request " + url.pathname);
      return route.abort();
    }
    return route.fallback();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(origin + "/");
  return { page, state, checks, garage: () => garage };
}

const button = (root, name) => root.getByRole("button", { name, exact: true });
const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });
const enter = page => button(page, "Set up ride").click();
async function inspect(page, stage) {
  const geometry = await page.evaluate(() => {
    const doc = document.documentElement, panel = document.querySelector("dialog[open]") || doc;
    return { width: doc.clientWidth, overflow: Math.max(doc.scrollWidth - doc.clientWidth, panel.scrollWidth - panel.clientWidth) };
  });
  assert.equal(geometry.width, page.viewportSize().width, stage + " uses the device viewport");
  assert.ok(geometry.overflow <= 1, stage + " fits horizontally " + JSON.stringify(geometry));
  if (process.env.ASTRA_WEB_SHOTS) {
    await page.screenshot({ path: join(process.env.ASTRA_WEB_SHOTS, stage + "-" + geometry.width + ".png"), animations: "disabled" });
  }
}

async function checkSetup(page) {
  const ride = dialog(page, "Set up ride");
  await button(ride, "Start ride").waitFor();
  assert.equal(await ride.getByLabel("Ride type", { exact: true }).count(), 0, "No Fitness mode switch");
  assert.equal(await ride.getByRole("button", { name: /^(Outdoor|Indoor|Record ride)$/ }).count(), 0);
  assert.equal(await page.locator('a[href*="fitness.inflite.ai"], a[href^="/fitness/"]').count(), 0);
  await inspect(page, "setup");
}

async function record(page, checks) {
  const ride = page.locator("dialog.rr[open]");
  const before = checks?.length;
  await button(ride, "Start ride").click();
  await button(ride, "Pause").waitFor();
  await ride.locator(".al-load").waitFor({ state: "hidden" });
  // Wait for recorded samples rather than guessing how long the engine takes to load.
  await page.waitForFunction(() => {
    const clock = document.querySelector(".al-totals > div:last-child b")?.textContent;
    return /^00:(0[3-9]|[1-5]\d)$/.test(clock);
  });
  await button(ride, "Pause").click();
  await dialog(page, "Ride paused").waitFor();
  if (checks) {
    assert.ok(checks.slice(before).includes("me"), "Starting verifies the separate session");
    const paused = checks.length;
    await button(ride, "Resume").click();
    await button(ride, "Pause").click();
    await dialog(page, "Ride paused").waitFor();
    assert.ok(checks.slice(paused).includes("me"), "Resuming verifies the separate session");
  }
  await button(ride, "Finish").click();
  await dialog(page, "Finish ride").waitFor();
  await ride.getByRole("img", { name: /Route ridden in Astra/ }).waitFor();
  await inspect(page, "finish");
  await ride.getByLabel("Ride name").fill("Astra test spin");
  return ride;
}

function checkFit(bytes) {
  const fit = readFit(bytes[0] === 0x1f ? gunzipSync(bytes) : bytes);
  assert.equal(fit.truncated, false);
  assert.ok(fit.messages.record.length >= 2, "The saved FIT contains ride samples");
}

async function checkStorage(page) {
  const kept = await page.evaluate(async () => {
    const { idb } = await import("/roof/idb.js");
    const keys = await idb.keys();
    const values = await Promise.all(keys.map(k => idb.get(k)));
    return JSON.stringify([keys, values, localStorage, sessionStorage, document.cookie, location.href]);
  });
  assert.ok(secrets.every(secret => !kept.includes(secret)), "No password, key or session token in browser storage");
}

test("Astra account forms switch by keyboard, keeping the username and clearing secrets", async t => {
  for (const width of [320, 390, 1440]) {
    const { page, checks } = await open(t, width);
    if (width === 320) await page.setViewportSize({ width, height: 568 });
    const create = button(page, "Create Astra account");
    const login = button(page, "Sign in to Astra");
    const mac = page.getByRole("link", { name: "Download for Mac", exact: true });
    const form = page.getByRole("dialog");
    const user = form.getByLabel("Astra username", { exact: true });
    const pass = form.getByLabel("Password", { exact: true });
    const code = form.getByLabel("Licence key", { exact: true });
    const focused = locator => locator.evaluate(el => el === document.activeElement);
    await create.waitFor();
    await inspect(page, "signin");
    const installer = await page.evaluate(async () => (await import("/ui.js")).astraForMac().querySelector("a[download]").href);
    assert.equal(await mac.getAttribute("href"), installer);
    await mac.click({ trial: true });
    await login.press("Enter");
    await user.waitFor();
    await inspect(page, "astra-login");
    assert.ok(await focused(user));
    await page.keyboard.press("Escape");
    await form.waitFor({ state: "hidden" });
    assert.ok(await focused(login), "Escape returns focus to the opener");

    await create.press("Enter");
    await code.waitFor();
    await inspect(page, "signup");
    assert.ok(await form.evaluate(el => el.scrollHeight <= el.clientHeight + 1), "Signup fits without scrolling");
    assert.ok(await focused(user));
    await user.fill(guest.handle);
    await page.keyboard.press("Tab");
    assert.ok(await focused(pass));
    await pass.fill(password);
    await code.fill(key);
    assert.equal(await pass.getAttribute("type"), "password");
    await button(form, "Show password").press("Enter");
    assert.equal(await pass.getAttribute("type"), "text");
    assert.equal(await pass.inputValue(), password);
    assert.equal(await code.getAttribute("type"), "password");
    await button(form, "Hide password").press("Enter");
    assert.equal(await pass.getAttribute("type"), "password");
    await button(form, "Show password").press("Enter");
    await button(form, "Sign in to Astra").press("Enter");
    await button(form, "Sign in").waitFor();
    assert.equal(await user.inputValue(), guest.handle);
    assert.equal(await pass.inputValue(), "");
    assert.equal(await pass.getAttribute("type"), "password");
    assert.equal(await code.isVisible(), false);
    await pass.fill(password);
    await button(form, "Create Astra account").press("Enter");
    await code.waitFor();
    assert.equal(await user.inputValue(), guest.handle);
    assert.equal(await pass.inputValue(), "");
    assert.equal(await code.inputValue(), "");
    assert.deepEqual(checks, [], "Changing forms must never sign in or claim a key");

    await pass.fill(password);
    await code.fill(key);
    await code.press("Enter");
    const start = button(page, "Set up ride");
    await start.waitFor();
    assert.ok(await focused(start), "The signed-in rider can immediately start setup");
    await page.getByText(guest.handle).waitFor();
    await inspect(page, "astra-home");
    assert.equal(await mac.getAttribute("href"), installer);
    await mac.click({ trial: true });
    await start.click({ trial: true });
    await Promise.all([
      page.waitForResponse(r => r.url() === licence && r.request().postDataJSON().action === "logout"),
      button(page, "Sign out").press("Enter"),
    ]);
    await login.waitFor();
    assert.equal(await start.count(), 0);
    assert.deepEqual(checks.filter(x => x !== "me"), ["signup", "logout"]);
    await checkStorage(page);
  }
});

test("Every InFlite rider can sign in, set up and upload a ride without a key", async t => {
  const { page, checks, state } = await open(t, 1440, { uploads: 1 });
  const create = button(page, "Create Astra account");
  await create.waitFor();
  await inspect(page, "signin");
  await create.click();
  const signup = dialog(page, "Create Astra account");
  await signup.getByLabel("Licence key", { exact: true }).waitFor();
  await inspect(page, "signup");
  await button(signup, "Cancel").click();
  await Promise.all([page.waitForURL(auth + "**"), button(page, "Sign in with InFlite").click()]);
  const url = new URL(page.url()), params = new URLSearchParams(url.hash.slice(1));
  assert.equal(url.origin + url.pathname, auth);
  assert.equal(params.get("signin"), "fitness");
  assert.ok(params.get("ask"));
  assert.equal(params.get("back"), origin + "/");
  assert.equal(params.get("jar"), "shared");
  state.me = meAnswer();
  await page.goto(origin + "/#signin=shared");
  await button(page, "Set up ride").waitFor();
  assert.equal(page.url(), origin + "/");
  const download = page.getByRole("link", { name: "Download for Mac", exact: true });
  const href = await download.getAttribute("href");
  assert.match(href, /^https:\/\/github\.com\/georgefarrowgreen1\/georgefarrowgreen\/releases\/download\/astra-mac-v[\w.-]+\/Astra-[\w.-]+-universal\.dmg$/);
  assert.equal(href, await page.evaluate(async () => (await import("/ui.js")).astraForMac().querySelector("a[download]").href));
  await inspect(page, "home");
  await enter(page);
  await checkSetup(page);
  assert.deepEqual(checks, [], "An InFlite session needs no licence");
  const ride = await record(page);
  assert.equal(state.uploads.length, 0);
  const [request] = await Promise.all([
    page.waitForRequest(origin + "/api/fitness/acts"),
    button(ride, "Save ride").click(),
  ]);
  await page.getByText("Ride saved to Fitness.", { exact: true }).waitFor();
  await button(page, "Set up ride").waitFor();
  assert.equal(request.method(), "POST");
  assert.equal(request.headers()["x-inflite-route-owner"], UID);
  const data = await new Response(request.postDataBuffer(), { headers: request.headers() }).formData();
  const meta = cleanAct(JSON.parse(data.get("meta")));
  assert.equal(meta.name, "Astra test spin");
  assert.equal(meta.sport, "ride");
  assert.equal(meta.indoor, true);
  assert.equal(meta.type, "fit");
  assert.equal(meta.sum.astraMap, true);
  assert.ok(meta.sum.route.length >= 4 && meta.sum.route.length <= 96);
  checkFit(new Uint8Array(await data.get("file").arrayBuffer()));
  assert.deepEqual(checks, []);
});

test("An Astra-only rider signs up once, returns without the key, and saves a local FIT", async t => {
  const { page, checks, garage } = await open(t, 320);
  const create = button(page, "Create Astra account");
  await create.waitFor();
  assert.equal(await button(page, "Set up ride").count(), 0);
  await inspect(page, "signin");
  const form = page.getByRole("dialog");
  const user = form.getByLabel("Astra username", { exact: true });
  const pass = form.getByLabel("Password", { exact: true });
  const code = form.getByLabel("Licence key", { exact: true });
  await create.click();
  await button(form, "Cancel").click();
  assert.deepEqual(checks, [], "Opening and cancelling registration does not claim a key");
  await create.click();
  await code.waitFor();
  await inspect(page, "signup");
  await user.fill(guest.handle);
  await pass.fill(password);
  await code.fill(invalid);
  await button(form, "Create account").click();
  await form.getByRole("alert").waitFor();
  assert.deepEqual(checks, ["signup"]);
  assert.equal(await button(page, "Set up ride").count(), 0);
  await pass.fill(password);
  await code.fill(key);
  await button(form, "Create account").click();
  await button(page, "Set up ride").waitFor();
  await checkStorage(page);
  await button(page, "Sign out").click();
  await button(page, "Sign in to Astra").click();
  await user.waitFor();
  assert.equal(await code.isVisible(), false);
  assert.equal(await pass.inputValue(), "");
  await user.fill(guest.handle);
  await pass.fill(password);
  await button(form, "Sign in").click();
  await button(page, "Set up ride").waitFor();
  assert.deepEqual(checks.filter(x => x !== "me"), ["signup", "signup", "logout", "signin"]);
  await enter(page);
  await checkSetup(page);
  assert.ok(checks.includes("me"), "Opening setup verifies the separate session");
  const setup = dialog(page, "Set up ride");
  assert.equal(await setup.locator('option[value="friends"]').count(), 0);
  assert.equal(await button(setup, "Open Companion").count(), 0);
  await button(setup, "Garage").click();
  await setup.locator("summary:visible").filter({ hasText: "Cloud setup" }).click();
  await button(setup, "Save to Astra").click();
  await button(setup, "Load from Astra").waitFor();
  assert.equal(garage().revision, 1);
  assert.ok(garage().setup);
  await button(setup, "Ride").click();
  const ride = await record(page, checks);
  assert.equal(await button(ride, "Save ride").count(), 0);
  const [download] = await Promise.all([page.waitForEvent("download"), button(ride, "Save FIT").click()]);
  assert.match(download.suggestedFilename(), /\.fit$/i);
  checkFit(await readFile(await download.path()));
  await ride.waitFor({ state: "detached" });
  await checkStorage(page);
});
