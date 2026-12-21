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
const password = "SyntheticPass-Only!", replacement = "New-Only-For-Tests!";
const tokens = ["47", "58", "69", "7a"].map(pair => pair.repeat(32));
const codes = ["1D75", "2FAE", "3C90"].map(group => "ASTRA-R-" + Array(8).fill(group).join("-"));
const secrets = [key, invalid, password, replacement, ...tokens, ...codes];
const accountFields = {
  check: ["key"], signup: ["handle", "password", "key"], signin: ["handle", "password"],
  recover: ["handle", "password", "recoveryCode"], renew: ["token", "password"],
  me: ["token"], logout: ["token"], setup: ["token", "owner", "value"],
};
const mime = { ".webmanifest": "application/manifest+json", ".png": "image/png", ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".webp": "image/webp" };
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

async function open(t, width, { uploads = 0, renewResponse } = {}) {
  const phone = width < 600;
  const context = await browser.newContext({
    viewport: { width, height: phone ? 760 : 900 }, isMobile: phone, hasTouch: phone,
    reducedMotion: "reduce", locale: "en-GB", serviceWorkers: "block",
  });
  const errors = [], checks = [];
  const state = { me: { signedIn: false } };
  // Avoid touching the system clipboard, even when exercising Copy code.
  await context.addInitScript(() => Object.defineProperty(navigator, "clipboard", {
    value: { async writeText(text) { window.copied = text; } },
  }));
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
  let currentPassword, recoveryCode, session, issued = 0, rotated = 0;
  let garage = { revision: 0, setup: null };
  await context.route(licence, async route => {
    const req = route.request(), headers = await req.allHeaders();
    const reject = status => route.fulfill({ status, json: { error: "Account unavailable" } });
    if (state.me.signedIn || req.method() !== "POST" || !headers["content-type"]?.includes("application/json") ||
        headers.cookie || headers.authorization || headers["x-inflite-route-owner"]) {
      errors.push("Unexpected or mixed account credentials");
      return reject(403);
    }
    const body = req.postDataJSON();
    checks.push(body.action);
    if (Object.keys(body).some(k => k !== "action" && !accountFields[body.action]?.includes(k))) {
      errors.push("Unexpected credentials in Astra request");
      return reject(400);
    }
    if (body.action === "check") {
      if (body.key !== key || currentPassword) return reject(400);
      return route.fulfill({ json: { available: true } });
    }
    if (["signup", "signin", "recover"].includes(body.action)) {
      if (body.handle !== guest.handle || !body.password || body.token) return reject(401);
      if (body.action === "signup") {
        if (currentPassword || body.key !== key || body.password !== password) return reject(400);
      } else {
        if (!currentPassword || "key" in body) return reject(400);
        if (body.action === "signin" && body.password !== currentPassword) return reject(401);
        if (body.action === "recover" && body.recoveryCode !== recoveryCode) return reject(400);
      }
      session = tokens[issued++];
      if (body.action === "signin") return route.fulfill({ json: { ...guest, token: session } });
      currentPassword = body.password;
      recoveryCode = codes[rotated++];
      return route.fulfill({ json: { ...guest, token: session, recoveryCode } });
    }
    if (!session || body.token !== session) return reject(401);
    if (body.action === "renew") {
      if (body.password !== currentPassword) return reject(400);
      recoveryCode = codes[rotated++];
      await renewResponse;
      return route.fulfill({ json: { recoveryCode } });
    }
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
    const size = geometry.width + (page.viewportSize().height === 568 ? "-compact" : "");
    await page.screenshot({
      path: join(process.env.ASTRA_WEB_SHOTS, stage + "-" + size + ".png"), animations: "disabled",
      mask: [page.locator('textarea[aria-label="Recovery code"]')], maskColor: "#102b40",
    });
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
    const clock = document.querySelector(".rh-cell[data-k=time] b")?.textContent;
    return /^00:(0[3-9]|[1-5]\d)$/.test(clock);
  });
  if (process.env.ASTRA_WEB_SHOTS) await page.screenshot({ path: process.env.ASTRA_WEB_SHOTS + "/ride-" + page.viewportSize().width + ".png" });
  await button(ride, "Pause").click();
  await dialog(page, "Ride paused").waitFor();
  if (process.env.ASTRA_WEB_SHOTS) await page.screenshot({ path: process.env.ASTRA_WEB_SHOTS + "/paused-" + page.viewportSize().width + ".png" });
  // The pause card says where the ride stands, waits on Resume, and P resumes.
  const card = ride.getByRole("group", { name: "Paused", exact: true });
  await card.getByText(/^\d\d:\d\d$/).waitFor();
  assert.ok(await button(card, "Resume").evaluate(el => el === document.activeElement), "Focus waits on Resume");
  await page.keyboard.press("p");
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
  assert.ok(secrets.every(secret => !kept.includes(secret)), "No password, key, recovery code or session token in browser storage");
}

const field = (form, name) => form.getByLabel(name, { exact: true });
async function acknowledge(page, expected, stage, { denyClipboard = false } = {}) {
  const form = dialog(page, "Save your recovery code");
  const code = field(form, "Recovery code");
  await code.waitFor();
  assert.equal(await code.inputValue(), expected);
  assert.equal(await code.isEditable(), false);
  await inspect(page, stage);
  await checkStorage(page);
  await page.keyboard.press("Escape");
  assert.ok(await form.isVisible(), "The one-time code requires acknowledgement");
  if (denyClipboard) {
    await page.evaluate(() => { navigator.clipboard.writeText = async () => { throw new Error("Denied"); }; });
    await button(form, "Copy code").click();
    assert.ok(await code.evaluate(el => el === document.activeElement &&
      el.selectionStart === 0 && el.selectionEnd === el.value.length), "The code can be copied manually");
  } else {
    await button(form, "Copy code").click();
    assert.equal(await page.evaluate(() => window.copied), expected);
    await page.evaluate(() => { delete window.copied; });
  }
  await button(form, "Done").press("Enter");
  await form.waitFor({ state: "hidden" });
  await button(page, "Set up ride").waitFor();
}

async function signOut(page) {
  const menu = button(page, "Account menu");
  if (await menu.getAttribute("aria-expanded") !== "true") await menu.click();
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url() === licence && r.request().postDataJSON().action === "logout"),
    button(page, "Sign out").press("Enter"),
  ]);
  assert.equal(response.status(), 200);
  await button(page, "Sign in to Astra").waitFor();
  assert.equal(await button(page, "Set up ride").count(), 0);
  await checkStorage(page);
}

test("Astra account forms switch by keyboard, keeping the username and clearing secrets", async t => {
  for (const width of [320, 390, 1440]) {
    const { page, checks } = await open(t, width);
    if (width === 320) await page.setViewportSize({ width, height: 568 });
    const create = button(page, "Create Astra account");
    const login = button(page, "Sign in to Astra");
    const mac = page.getByRole("link", { name: "Download for Mac", exact: true });
    const form = page.getByRole("dialog");
    const user = field(form, "Astra username"), pass = field(form, "Password"), code = field(form, "Licence key");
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
    assert.ok(await focused(code));
    assert.equal(await code.getAttribute("type"), "password");
    assert.equal(await pass.isVisible(), false);
    await button(form, "Sign in with InFlite").click({ trial: true });
    await code.fill(key);
    await code.press("Enter");
    await user.waitFor();
    await inspect(page, "details");
    assert.deepEqual(checks, ["check"], "A valid key can be checked without claiming it");
    assert.ok(await focused(user));
    await user.fill(guest.handle);
    await page.keyboard.press("Tab");
    assert.ok(await focused(pass));
    await pass.fill(password);
    assert.equal(await pass.getAttribute("type"), "password");
    await button(form, "Show password").press("Enter");
    assert.equal(await pass.getAttribute("type"), "text");
    assert.equal(await pass.inputValue(), password);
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
    assert.equal(await code.inputValue(), "");
    assert.deepEqual(checks, ["check"], "Changing forms must never sign in or claim a key");

    await code.fill(key);
    await code.press("Enter");
    await user.waitFor();
    assert.equal(await user.inputValue(), guest.handle);
    assert.equal(await pass.inputValue(), "");
    await pass.fill(password);
    await pass.press("Enter");
    await acknowledge(page, codes[0], "recovery-code");
    const start = button(page, "Set up ride");
    await start.waitFor();
    assert.ok(await focused(start), "The signed-in rider can immediately start setup");
    await start.click({ trial: true });
    await button(page, "Account menu").click();
    await page.getByText(guest.handle).waitFor();
    await inspect(page, "astra-home");
    assert.equal(await mac.getAttribute("href"), installer);
    await mac.click({ trial: true });
    await signOut(page);
    assert.deepEqual(checks.filter(x => x !== "me"), ["check", "check", "signup", "logout"]);
  }
});

async function createAccount(page, form) {
  await field(form, "Licence key").fill(key);
  await button(form, "Continue").click();
  await field(form, "Astra username").fill(guest.handle);
  await field(form, "Password").fill(password);
  await button(form, "Create account").click();
  await acknowledge(page, codes[0], "recovery-code");
}

test("An Astra-only rider can renew a recovery code, reset a password and sign back in", async t => {
  const release = Promise.withResolvers();
  const { page, checks } = await open(t, 390, { renewResponse: release.promise });
  const form = page.getByRole("dialog");
  const user = field(form, "Astra username"), pass = field(form, "Password");
  const signIn = button(page, "Sign in to Astra");
  await button(page, "Create Astra account").click();
  await createAccount(page, form);

  await button(page, "Account menu").click();
  await button(page, "Account settings").click();
  const settings = dialog(page, "Account settings");
  await settings.waitFor();
  await inspect(page, "account");
  await button(settings, "Recovery code").click();
  await field(settings, "Password").fill(replacement);
  await button(settings, "Generate recovery code").click();
  await settings.getByRole("alert").waitFor();
  await field(settings, "Password").fill(password);
  try {
    await Promise.all([
      page.waitForRequest(r => r.url() === licence && r.postDataJSON().action === "renew"),
      button(settings, "Generate recovery code").click(),
    ]);
    assert.ok(await button(settings, "Cancel").isDisabled());
    await page.keyboard.press("Escape");
    assert.ok(await settings.isVisible(), "Pending renewal must not lose its one-time code");
  } finally {
    release.resolve();
  }
  await acknowledge(page, codes[1], "renewed-code");
  await signOut(page);

  await signIn.click();
  await user.fill(guest.handle);
  await button(form, "Forgot password?").click();
  const reset = dialog(page, "Reset password");
  const recovery = field(reset, "Recovery code"), next = field(reset, "New password");
  await reset.waitFor();
  await inspect(page, "reset");
  assert.equal(await user.inputValue(), guest.handle);
  assert.equal(await next.inputValue(), "");
  // A previously issued code must not let the rider into Astra.
  await recovery.fill(codes[0]);
  await next.fill(replacement);
  await button(reset, "Reset password").click();
  await reset.getByRole("alert").waitFor();
  assert.equal(await button(page, "Set up ride").count(), 0);
  await recovery.fill(codes[1]);
  await next.fill(replacement);
  await button(reset, "Reset password").click();
  await acknowledge(page, codes[2], "reset-code", { denyClipboard: true });
  await signOut(page);

  await signIn.click();
  await user.fill(guest.handle);
  await pass.fill(password);
  await button(form, "Sign in").click();
  await form.getByRole("alert").waitFor();
  await pass.fill(replacement);
  await button(form, "Sign in").click();
  await button(page, "Set up ride").waitFor();
  await signOut(page);
  assert.deepEqual(checks.filter(x => x !== "me"), [
    "check", "signup", "renew", "renew", "logout", "recover", "recover", "logout", "signin", "signin", "logout",
  ]);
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
  await button(page, "Account menu").click();
  const download = page.getByRole("link", { name: "Download for Mac", exact: true });
  const href = await download.getAttribute("href");
  assert.match(href, /^https:\/\/github\.com\/georgefarrowgreen1\/georgefarrowgreen\/releases\/download\/astra-mac-v[\w.-]+\/Astra-[\w.-]+-universal\.dmg$/);
  assert.equal(href, await page.evaluate(async () => (await import("/ui.js")).astraForMac().querySelector("a[download]").href));
  await inspect(page, "home");
  // The page links a manifest that a browser can install from.
  assert.equal(await page.locator('link[rel="manifest"]').getAttribute("href"), "/astra.webmanifest");
  const app = await page.evaluate(async () => (await fetch("/astra.webmanifest")).json());
  assert.equal(app.name, "Astra");
  assert.equal(app.display, "standalone");
  for (const size of ["192x192", "512x512"]) assert.ok(app.icons.some(i => i.sizes === size && i.type === "image/png"), "A " + size + " icon");
  for (const icon of [...app.icons.map(i => i.src), "/astra-touch-180.png"]) {
    const loaded = await page.evaluate(async src => (await fetch(src)).status, icon);
    assert.equal(loaded, 200, icon + " loads");
  }
  await button(page, "Account menu").click();
  // The Home tiles open setup on their own tab.
  await button(page, "Garage").click();
  const garage = dialog(page, "Set up ride");
  await garage.getByRole("button", { name: "Garage", pressed: true }).waitFor();
  await button(garage, "Close").click();
  await garage.waitFor({ state: "hidden" });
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
  const user = field(form, "Astra username"), pass = field(form, "Password"), code = field(form, "Licence key");
  await create.click();
  await button(form, "Cancel").click();
  assert.deepEqual(checks, [], "Opening and cancelling registration does not claim a key");
  await create.click();
  await code.waitFor();
  await inspect(page, "signup");
  await code.fill(invalid);
  await button(form, "Continue").click();
  await form.getByRole("alert").waitFor();
  assert.deepEqual(checks, ["check"]);
  assert.equal(await button(page, "Set up ride").count(), 0);
  await code.fill(key);
  await button(form, "Continue").click();
  await button(form, "Back").click();
  await code.waitFor();
  assert.deepEqual(checks, ["check", "check"]);
  await createAccount(page, form);
  await signOut(page);
  await button(page, "Sign in to Astra").click();
  await user.waitFor();
  assert.equal(await code.isVisible(), false);
  assert.equal(await pass.inputValue(), "");
  await user.fill(guest.handle);
  await pass.fill(password);
  await button(form, "Sign in").click();
  await button(page, "Set up ride").waitFor();
  assert.deepEqual(checks.filter(x => x !== "me"), ["check", "check", "check", "signup", "logout", "signin"]);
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

test("Astra invitations lead to a private rider overview with favourites and Quick Ride", async t => {
  for (const width of [390, 1440]) {
    const { page, state } = await open(t, width);
    if(width===1440)state.me = meAnswer();
    await page.goto("about:blank"); // A fresh navigation from the invitation
    await page.goto(origin + "/#create");
    const form = page.getByRole("dialog");
    await field(form, "Licence key").evaluate((el, key) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "Your Astra invitation\n" + key + "\nhttps://astra.inflite.ai/#create");
      el.dispatchEvent(new ClipboardEvent("paste", { clipboardData, cancelable: true }));
    }, key);
    assert.equal(await field(form, "Licence key").inputValue(), key);
    assert.equal(page.url(), origin + "/");
    state.me = { signedIn: false };
    await createAccount(page, form);
    await button(page, "Guided setup").waitFor();
    assert.doesNotMatch(await page.locator(".aw-dashboard").innerText(), /undefined|null/);
    await signOut(page);
    assert.equal(await page.locator(".aw-dashboard").count(), 0);
    await page.evaluate(async owner => {
      const { idb } = await import("/roof/idb.js");
      const { noteRide } = await import("/astra-home.js");
      await idb.put(["astra-preferences", owner], { last: { name: "Orchard", route: "orchard", dir: 1 },
        favorites: [{ name: "Lake Alba", route: "lake", dir: 1 }] });
      await idb.put(["astra", owner], { records: {}, roads: [], distance: 18750, gain: 100, rides: 4, peaks: ["pass"], honours: ["First ascent"], weeks: { week: "pass" } });
      const start = Date.UTC(2026, 11, 16, 12);
      await noteRide(idb, owner, { start }, { dist: 18500, secs: 2700 });
      await noteRide(idb, owner, { start }, { dist: 18750, secs: 2700 });
      await noteRide(idb, "another", { start }, { dist: 79700, secs: 4200 });
    }, guest.id);
    await button(page, "Sign in to Astra").click();
    await field(form, "Astra username").fill(guest.handle);
    await field(form, "Password").fill(password);
    await button(form, "Sign in").click();
    await page.locator(".aw-portrait svg").first().waitFor();
    assert.equal(await page.locator(".aw-home").getAttribute("data-region"), "coast");
    assert.match(await page.locator(".aw-dashboard").innerText(), /First ascent/);
    assert.equal(await page.locator(".aw-recent div").count(), 1);
    assert.equal(await page.locator(".aw-recent strong").innerText(), "18.8 km");
    await inspect(page, "rider");
    const sound = button(page, "Ambient sound");
    await sound.click();
    await page.locator('.aw-circle[aria-pressed="true"]').waitFor();
    await button(page, width === 390 ? "Lake Alba" : "Quick Ride").click();
    await checkSetup(page);
    assert.equal(await sound.getAttribute("aria-pressed"), "false");
    assert.equal(await page.locator(".as-route-name h3").innerText(), width === 390 ? "Lake Alba" : "Orchards & meadows");
  }
});

test("Setup keeps a fitting route column in view on a wide window, and segmented pills follow the choice", async t => {
  const { page, state } = await open(t, 1280);
  state.me = meAnswer();
  await page.reload();
  const setup = dialog(page, "Set up ride");
  const column = () => page.evaluate(async () => {
    const body = document.querySelector("dialog[open] .rr-body"), course = body.querySelector(".al-course");
    const options = course.closest(".al-options");
    body.scrollTop = 0;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const start = course.getBoundingClientRect().top;
    body.scrollTop = body.scrollHeight;
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    const view = body.getBoundingClientRect(), box = course.getBoundingClientRect();
    return { stick: options.hasAttribute("data-stick"), position: getComputedStyle(course).position, scrolled: body.scrollTop,
      start, top: box.top, bottom: box.bottom, viewTop: view.top, viewBottom: view.bottom, height: course.offsetHeight, room: body.clientHeight };
  });
  for (const [width, height, wide] of [[1280, 720, true], [1440, 760, true], [820, 1180, false], [390, 844, false]]) {
    await page.setViewportSize({ width, height });
    if (!await setup.isVisible()) await enter(page);
    await button(setup, "Start ride").waitFor();
    await page.waitForFunction(wide => !!document.querySelector(".al-options[data-stick]") === wide, wide);
    const c = await column();
    if (wide) {
      // The right column scrolls; the whole route column stays inside the scroll area.
      assert.ok(c.scrolled > 20, width + ": setup scrolls " + JSON.stringify(c));
      assert.equal(c.position, "sticky");
      assert.ok(c.top >= c.viewTop - 1 && c.bottom <= c.viewBottom + 1, width + ": route column stays in view " + JSON.stringify(c));
    } else assert.notEqual(c.position, "sticky", width + ": a single column scrolls as one");
  }
  // A route column taller than the scroll area is never pinned, so its end stays reachable.
  await page.setViewportSize({ width: 1280, height: 430 });
  await page.waitForTimeout(300);
  const short = await column();
  assert.ok(!short.stick && short.height > short.room - 8, JSON.stringify(short));
  assert.notEqual(short.position, "sticky");

  // On a tall window the map takes the height the column has left: no dead band under the route chips, and
  // the column still ends inside the scroll area. A single column keeps its own map height.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForFunction(() => !!document.querySelector(".al-options[data-stick][data-fill]"));
  const tall = await page.evaluate(() => {
    const body = document.querySelector("dialog[open] .rr-body"), course = body.querySelector(".al-course");
    const end = body.getBoundingClientRect().bottom - parseFloat(getComputedStyle(body).paddingBottom);
    return { gap: end - course.getBoundingClientRect().bottom, map: course.querySelector(".al-atlas").offsetHeight };
  });
  assert.ok(tall.gap >= 0 && tall.gap <= 12 && tall.map >= 300, "the map fills its column " + JSON.stringify(tall));
  // The settings areas' bar sticks again now the window is tall enough. In the short window above it did not
  // stick, so the sliding pill anchored it in the flow; that anchor must not outlast the layout it was for.
  await page.waitForFunction(() => !document.querySelector("dialog[open] .as-nav").classList.contains("as-anchor")).catch(() => {});
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector("dialog[open] .as-nav")).position), "sticky",
    "the settings bar sticks after a short window");
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.waitForFunction(() => !document.querySelector(".al-options[data-fill]"));
  assert.equal(await page.evaluate(() => document.querySelector(".al-options").style.getPropertyValue("--as-map-fill")), "");

  // Segmented controls: the pill sits under the pressed option and moves with it.
  await page.setViewportSize({ width: 1280, height: 800 });
  const pill = selector => page.evaluate(selector => {
    const group = document.querySelector(selector), on = group.querySelector('[aria-pressed="true"]');
    const g = group.getBoundingClientRect(), b = on.getBoundingClientRect();
    const x = parseFloat(group.style.getPropertyValue("--pill-x")), w = parseFloat(group.style.getPropertyValue("--pill-w"));
    return { pilled: group.classList.contains("as-pilled"), offset: Math.abs(g.left + group.clientLeft + x - b.left), width: Math.abs(w - b.width), pressed: on.textContent.trim() };
  }, selector);
  await button(setup, "Change route").click();
  const picker = dialog(page, "Choose a route");
  const filters = picker.getByRole("group", { name: "Filter routes" });
  await filters.waitFor();
  for (const name of ["Climbs", "Flat"]) {
    await button(filters, name).click();
    await page.waitForFunction(name => document.querySelector(".as-route-filters [aria-pressed=true]")?.textContent.trim() === name, name);
    await page.waitForTimeout(100);
    const p = await pill(".as-route-filters");
    assert.ok(p.pilled && p.offset < 1.5 && p.width < 1.5, name + ": pill under the pressed filter " + JSON.stringify(p));
    assert.equal(await button(filters, name).getAttribute("aria-pressed"), "true");
  }
  await page.keyboard.press("Escape");
  await picker.waitFor({ state: "hidden" });
  // The settings areas: Display, then back to Ride; Garage's own switcher too.
  for (const area of ["Display", "Garage", "Ride"]) {
    await setup.getByRole("group", { name: "Ride settings" }).getByRole("button", { name: area, exact: true }).click();
    await page.waitForTimeout(100);
    const p = await pill(".as-nav");
    assert.ok(p.pilled && p.offset < 1.5 && p.width < 1.5 && p.pressed === area, area + ": " + JSON.stringify(p));
    // This browser has no WebGL: once the 3D model has given up, the Garage shows its flat picture of the kit,
    // never an empty stage with rotate and view controls that do nothing.
    if (area === "Garage") {
      await page.waitForFunction(() => {
        const stage = document.querySelector(".ag-display");
        return stage?.offsetHeight > 100 && !stage.querySelector("canvas[role=img]:not([hidden])");
      });
      assert.equal(await page.locator(".ag-camera").isVisible(), false);
    }
  }
  // Rows that change places glide on a spring, and only with motion allowed.
  const glide = () => page.evaluate(async () => {
    const { flipRows } = await import("/astra-deck.js");
    const list = document.createElement("div");
    document.querySelector("dialog[open] .rr-body").append(list);
    const rows = order => order.map(key => {
      const row = document.createElement("div");
      row.textContent = key; row.style.height = "30px"; row.dataset.key = key;
      return row;
    });
    flipRows(list, rows(["a", "b", "c"]));
    flipRows(list, rows(["c", "a", "b"]));
    const moving = [...list.children].map(el => el.getAnimations().length);
    list.remove();
    return moving;
  });
  assert.deepEqual(await glide(), [0, 0, 0], "Reduced motion places rows at once");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  assert.deepEqual(await glide(), [1, 1, 1], "Each row that moved glides from where it was");
});
