// Standalone web host, unmodified Fitness routes, volatile SQLite and Chromium's
// virtual authenticator. Requests outside the local fixture are always blocked.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { after, before, test } from "node:test";
import { fixture } from "./unit/fixtures/fitness-social.mjs";
import { astraHost } from "../../functions/_astrahost.js";
import { onRequest as fitness } from "../../functions/api/fitness/[[path]].js";
import { astraAccount, issueAstra } from "../../functions/_astra-licence.js";

const { chromium } = createRequire(import.meta.url)("playwright");
const origin = "https://astra.inflite.ai", endpoint = "/api/fitness/astra-licence", cookie = "__Host-astra-trusted";
const creds = { handle: "virtual_rider", password: "Local fixture only! 9" };
const button = (scope, name) => scope.getByRole("button", { name, exact: true });
const field = (scope, name) => scope.getByLabel(name, { exact: true });
const mime = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp" };
const assets = {
  async fetch(request) {
    const { pathname } = new URL(request.url);
    const path = pathname === "/fitness/astra/" ? pathname + "index.html" : pathname;
    if (!path.startsWith("/fitness/") || !mime[extname(path)]) return new Response(null, { status: 404 });
    return new Response(await readFile(new URL("../.." + path, import.meta.url)), { headers: { "Content-Type": mime[extname(path)] } });
  },
};
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM || "/usr/bin/chromium",
    args: ["--disable-webgl", "--host-resolver-rules=MAP * ~NOTFOUND"] });
});
after(async () => browser?.close());

async function start(t, width) {
  const { env, sql } = await fixture();
  env.ASSETS = assets;
  const { key } = await issueAstra(env);
  const seeded = await astraAccount(env, { action: "signup", ...creds, key }, "192.0.2.1");
  await astraAccount(env, { action: "logout", token: seeded.token }, "192.0.2.1");
  const ctx = await browser.newContext({ viewport: { width, height: width < 600 ? 760 : 900 },
    hasTouch: width < 600, isMobile: width < 600, serviceWorkers: "block", reducedMotion: "reduce" });
  const errors = [], calls = [], secrets = [key, seeded.token, seeded.recoveryCode, creds.password];
  t.after(async () => {
    await ctx.unrouteAll({ behavior: "wait" });
    await ctx.close();
    sql.close();
    assert.deepEqual(errors, []);
  });
  await ctx.routeWebSocket("**/*", socket => { socket.close(); errors.push("Unexpected socket"); });
  await ctx.route("**/*", async route => {
    const raw = route.request(), url = new URL(raw.url());
    if (url.origin !== origin) {
      errors.push("Unexpected external request");
      return route.abort();
    }
    if (secrets.some(v => url.href.includes(v))) errors.push("Credential in URL");
    const request = new Request(url, { method: raw.method(), headers: await raw.allHeaders(), body: raw.postData() });
    const next = () => fitness({ env, request, params: { path: url.pathname.slice("/api/fitness/".length).split("/") } });
    const response = await astraHost({ env, request, next }, url);
    if (url.pathname === endpoint) {
      const { action } = raw.postDataJSON(), data = await response.clone().json();
      calls.push({ action, status: response.status });
      if (data.token) secrets.push(data.token);
      if (data.refreshToken || !/no-store/.test(response.headers.get("Cache-Control"))) errors.push("Unsafe credential response");
      if (action.startsWith("passkey-") && request.headers.has("cookie")) errors.push("Passkey request carried cookies");
    } else if (!response.ok && !["/favicon.ico","/version"].includes(url.pathname)) {
      errors.push("Resource unavailable " + url.pathname);
    }
    return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers),
      body: Buffer.from(await response.arrayBuffer()) });
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(9000);
  page.on("pageerror", error => errors.push(error.name));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", { options: { protocol: "ctap2", ctap2Version: "ctap2_1",
    transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  const trust = async () => (await ctx.cookies(origin)).find(c => c.name === cookie);
  async function inspect(name) {
    const saved = await trust();
    if (saved) secrets.push(saved.value);
    const result = await page.evaluate(() => {
      const root = document.documentElement, panel = document.querySelector("dialog[open]") || root;
      return { overflow: Math.max(root.scrollWidth - root.clientWidth, panel.scrollWidth - panel.clientWidth),
        storage: JSON.stringify([location.href, history.state, document.cookie, localStorage, sessionStorage]) };
    });
    assert.ok(result.overflow <= 1, name + " fits horizontally");
    assert.ok(!secrets.some(value => result.storage.includes(value)), name + " keeps credentials out of page storage");
    if (process.env.ASTRA_TRUST_SHOTS) await page.screenshot({ path: join(process.env.ASTRA_TRUST_SHOTS, name+"-"+width+".png"),
      animations: "disabled", mask: [page.locator("textarea,input[type=password]")] });
  }
  await page.goto(origin + "/");
  const secondDevice = () => astraAccount(env, { action: "signin", ...creds }, "192.0.2.2");
  return { page, sql, calls, trust, inspect, secondDevice, dialog: page.getByRole("dialog") };
}

for (const width of [320, 1440]) test("Astra trusted web session and passkey sign-in at " + width, async t => {
  const { page, sql, calls, trust, inspect, secondDevice, dialog } = await start(t, width);
  const signIn = button(page, "Sign in to Astra"), settings = button(page, "Account menu");
  const openSettings = async () => { await settings.click(); await button(page, "Account settings").click(); };
  await signIn.click();
  const remember = dialog.getByRole("checkbox", { name: "Remember this device" });
  assert.equal(await remember.isChecked(), false);
  await inspect("signin");
  await field(dialog, "Astra username").fill(creds.handle);
  await field(dialog, "Password").fill(creds.password);
  await remember.check();
  await button(dialog, "Sign in").click();
  await settings.waitFor();
  const saved = await trust();
  assert.ok(saved?.httpOnly && saved.secure && saved.path === "/" && saved.sameSite === "Strict");
  assert.ok(saved.domain === "astra.inflite.ai");
  await inspect("trusted");
  await page.reload();
  await settings.waitFor();
  const renewed = await trust();
  assert.ok(renewed && saved.value !== renewed.value, "reload rotates the opaque refresh credential");
  assert.ok(calls.some(c => c.action === "refresh" && c.status === 200));
  await secondDevice();
  await openSettings();
  for (const section of ["Passkeys", "Devices", "Change password", "Recovery code"]) await button(dialog, section).waitFor();
  await inspect("settings");
  const refreshes = calls.filter(c => c.action === "refresh").length;
  await page.clock.setFixedTime(new Date(Date.now() + 86400000));
  await button(dialog, "Devices").click();
  await dialog.getByText("This device", { exact: true }).waitFor();
  await dialog.getByText("Remembered until ", { exact: false }).waitFor();
  assert.equal(calls.filter(c => c.action === "refresh").length, refreshes + 1, "a long-open tab renews before access");
  await inspect("devices");
  await button(dialog, "Sign out").click();
  await dialog.getByText("Sign out device?", { exact: true }).waitFor();
  await button(dialog, "Sign out").click();
  await dialog.getByText("Signed out.", { exact: true }).waitFor();
  await dialog.getByText("This device", { exact: true }).waitFor();
  assert.equal(await button(dialog, "Sign out").count(), 0);
  assert.equal(sql.prepare("SELECT COUNT(DISTINCT id) n FROM fx_astra_clients").get().n, 1);
  await button(dialog, "Back").click();
  await button(dialog, "Passkeys").click();
  await button(dialog, "Add passkey").click();
  await field(dialog, "Current password").fill("Incorrect local fixture");
  await button(dialog, "Add passkey").click();
  await dialog.getByText("Check your current password and try again.", { exact: true }).waitFor();
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_passkeys").get().n, 0);
  await field(dialog, "Current password").fill(creds.password);
  const added = page.waitForResponse(r => r.url() === origin + endpoint && r.request().postDataJSON().action === "passkey-add");
  await button(dialog, "Add passkey").click();
  assert.ok((await added).ok());
  await button(dialog, "Remove").waitFor();
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_passkeys").get().n, 1);
  await inspect("registered");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  const logout = page.waitForResponse(r => r.url() === origin + endpoint && r.request().postDataJSON().action === "logout");
  await button(page, "Account menu").click();
  await button(page, "Sign out").click();
  await (await logout).finished();
  await signIn.waitFor();
  assert.ok(!(await trust()), "sign out clears the trusted cookie");
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_sessions").get().n, 0);
  await page.reload();
  await signIn.click();
  assert.equal(await remember.isChecked(), false);
  await button(dialog, "Use a passkey").click();
  await settings.waitFor();
  assert.ok(calls.some(c => c.action === "passkey-signin" && c.status === 200));
  assert.ok(!(await trust()), "passkey sign-in does not silently remember a device");
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM pg_sessions").get().n, 0);
  await inspect("passkey");
  await openSettings();
  await button(dialog, "Change password").click();
  await field(dialog, "Current password").fill(creds.password);
  await field(dialog, "New password").fill(creds.password + " updated");
  await inspect("change");
  await button(dialog, "Change password").click();
  await dialog.getByText("Password changed.", { exact: true }).waitFor();
  assert.equal(sql.prepare("SELECT COUNT(*) n FROM fx_astra_passkeys").get().n, 0);
  await button(dialog, "Passkeys").click();
  await dialog.getByText("No passkeys added yet.", { exact: true }).waitFor();
  await inspect("cleared");
});

test("Signing out an older Astra tab leaves the newer remembered profile usable", async t => {
  const { page, trust, calls } = await start(t, 390);
  const next = await page.context().newPage();
  await next.goto(origin + "/");
  for (const tab of [page, next]) {
    await button(tab, "Sign in to Astra").click();
    const modal = tab.getByRole("dialog");
    await field(modal, "Astra username").fill(creds.handle);
    await field(modal, "Password").fill(creds.password);
    await modal.getByRole("checkbox", { name: "Remember this device" }).check();
    await button(modal, "Sign in").click();
    await button(tab, "Account menu").waitFor();
  }
  const saved = await trust();
  assert.ok(saved);
  const logout = page.waitForResponse(r => r.url() === origin + endpoint && r.request().postDataJSON().action === "logout");
  await button(page, "Account menu").click();
  await button(page, "Sign out").click();
  await (await logout).finished();
  assert.ok((await trust())?.value === saved.value);
  await next.reload();
  await button(next, "Account menu").waitFor();
  assert.ok(calls.some(c => c.action === "refresh" && c.status === 200));
});
