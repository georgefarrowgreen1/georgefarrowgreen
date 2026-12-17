import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequest } from "../../../functions/_middleware.js";
import { onRequest as fitness } from "../../../functions/api/fitness/[[path]].js";
import { issueSession, hex, sha256 } from "../../../functions/_pigeon.js";
import { withSession } from "../../../functions/_account.js";
import { fixture } from "./fixtures/fitness-social.mjs";
import { isAstra } from "../../../functions/_astrahost.js";
import { FIT_SECURITY } from "../../../functions/_fitapp.js";
import { returnFor } from "../../../account/identity-location.js";

const home = "https://astra.inflite.ai/";
const dir = new URL("../../../fitness/", import.meta.url);

// Exercise actual routing including the global API exceptions. The asset mock
// identifies its source path so a fallback to the Fitness page cannot pass.
const env = { ASSETS: { async fetch(req) {
  const path = new URL(req.url).pathname;
  if (path === "/min/manifest.json") return Response.json({});
  if (path === "/fitness/app.js") return new Response(readFileSync(new URL("app.js", dir)));
  const type = path.endsWith("/") ? "text/html" : "text/javascript";
  return new Response(req.method === "HEAD" ? null : path, { headers: { "Content-Type": type } });
} } };
function get(path, method = "GET", bindings = env) {
  return onRequest({ env: bindings, request: new Request(home.slice(0, -1) + path, { method }),
    next: () => new Response("API") });
}

test("Astra serves only its own document with Fitness security and version", async () => {
  assert.ok(isAstra(new URL(home), {}));
  for (const host of ["astra.georgefarrowgreen.com", "astra.inflite.ai.example", "fitness.inflite.ai", "inflite.ai"])
    assert.equal(isAstra({ hostname: host }, {}), false);
  for (const path of ["/", "/index.html?fresh=1"]) {
    const response = await get(path);
    assert.equal(await response.text(), "/fitness/astra/");
    assert.equal(response.headers.get("Cache-Control"), "no-cache");
    for (const [key, value] of Object.entries(FIT_SECURITY)) assert.equal(response.headers.get(key), value);
    assert.match(response.headers.get("Content-Security-Policy"), /wss:\/\/fitness\.inflite\.ai\/api\/fitness\/ride-stream/);
  }
  const version = await get("/version");
  const { app, build } = await version.json();
  assert.equal(app, "astra");
  assert.ok(readFileSync(new URL("app.js", dir), "utf8").includes('const BUILD = "' + build + '"'));
  assert.equal(version.headers.get("Cache-Control"), "no-store");
  assert.equal((await get("/", "HEAD")).status, 200);
  assert.equal((await get("/", "POST")).status, 404);
});

test("Astra rejects aliases, service workers, unrelated assets and HTML fallbacks", async () => {
  for (const path of ["/fitness/", "/fitness/astra/", "/app.js", "/sw.js", "//alpine.js", "/%61lpine.js",
    "/roof/fitness.js", "/roof%2Fidb.js", "/routes-demo", "/min/fitness/app.js", "/account/", "/.well-known/webauthn"])
    assert.equal((await get(path)).status, 404, path);
  const fallback = { ASSETS: { fetch: async () => new Response("<html>", { headers: { "Content-Type": "text/html" } }) } };
  assert.equal((await get("/astra.svg", "GET", fallback)).status, 404);
});

test("Astra's static list covers the recorder's modules, workers and styles", async () => {
  const page = readFileSync(new URL("astra/index.html", dir), "utf8");
  const files = new Set([...page.matchAll(/(?:href|src)=["']\/([^"']+)["']/g)].map(match => match[1]));
  assert.ok(files.has("astra-web.js"));
  for (const file of files) {
    const response = await get("/" + file + "?v=test");
    assert.equal(await response.text(), "/fitness/" + file, file);
    const url = new URL(file, dir), source = readFileSync(url, "utf8");
    if (!file.endsWith(".js")) continue;
    for (const [, dependency] of source.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|new URL\(\s*)["'](\.{1,2}\/[^"']+\.(?:js|css|svg|webp))["']/g))
      files.add(new URL(dependency, url).pathname.slice(dir.pathname.length));
  }
  for (const file of ["alpine.js", "alpine.css", "alpine-scene.js", "reader.js"])
    assert.ok(files.has(file), file);
});

test("Astra dispatches only its exact Fitness API methods and paths", async () => {
  for (const [method, paths] of [
    ["GET", ["me", "acts/12-a_b", "routes/plan", "weather", "astra-setup"]],
    ["POST", ["handback", "acts", "ride-weather", "astra-licence", "astra-setup", "ride-world", "astra"]],
  ]) for (const path of paths) assert.equal(await (await get("/api/fitness/" + path, method)).text(), "API", path);
  for (const path of ["api/account/me", "api/status", "api/vitals", "api/bugs", "api/inflite-contact",
    "api/fitness/me/older", "api/fitness/acts/id/review", "api/fitness/acts/" + "x".repeat(41),
    "api/fitness/acts/id%2freview", "api/fitness/astra-setup/", "api/fitness/garmin-tick"])
    for (const method of ["GET", "POST"]) assert.equal((await get("/" + path, method)).status, 404, path);
  for (const [method, path] of [["PUT", "me"], ["GET", "astra"], ["GET", "astra-licence"], ["DELETE", "acts/id"], ["POST", "routes/plan"]])
    assert.equal((await get("/api/fitness/" + path, method)).status, 404, method + " " + path);
});

test("only Fitness sign-in can return to the exact dedicated Astra address", () => {
  const where = new URL("https://inflite.ai/auth/");
  assert.equal(returnFor(where, "fitness", home), home);
  assert.equal(returnFor(where, "weather", home), "https://inflite.ai/weather/");
  for (const back of [home + "app.js", home + "?next=x", home + "#signin=x", "https://astra.inflite.ai.example/",
    "https://x@astra.inflite.ai/", "https://astra.inflite.ai:444/", "http://astra.inflite.ai/"])
    assert.equal(returnFor(where, "fitness", back), "https://inflite.ai/fitness/", back);
});

test("an InFlite sign-in opens the private garage without a key but keeps owner and origin checks", async t => {
  const { env, sql } = await fixture();
  t.after(() => sql.close());
  const owner = "maya-internal";
  const login = new Request("https://inflite.ai/auth/", { headers: { Origin: "https://inflite.ai" } });
  const session = await issueSession(env, owner, login);
  const response = await withSession(new Response(), login, env, hex(await sha256(session)));
  const sessionCookie = response.headers.getSetCookie()[0];
  assert.match(sessionCookie, /^__Secure-account=.*; Domain=inflite\.ai; HttpOnly; SameSite=Lax; Secure;/);
  const cookie = sessionCookie.split(";")[0];
  async function api(headers = {}) {
    const request = new Request(home + "api/fitness/astra-setup", {
      headers: { Cookie: cookie, "X-Inflite-Route-Owner": owner, ...headers },
    });
    return onRequest({ env, request, next: () => fitness({ env, request, params: { path: ["astra-setup"] } }) });
  }
  const garage = await api();
  assert.equal(garage.status, 200);
  assert.deepEqual(await garage.json(), { revision: 0, setup: null });
  assert.equal((await api({ Cookie: "" })).status, 401);
  assert.equal((await api({ "X-Inflite-Route-Owner": "alex-internal" })).status, 401);
  assert.equal((await api({ Origin: "https://fitness.inflite.ai" })).status, 403);
});
