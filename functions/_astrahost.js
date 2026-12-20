// A separate origin for the browser rider. Share only the recorder's assets
// and API calls, never Fitness navigation, its service worker or other apps.
import { notFound } from "./_app.js";
import { FIT_SECURITY } from "./_fitapp.js";
import { assets } from "./_min.js";
import { appsSite } from "./_sites.js";
import { buildOf, REQUIRED } from "./_version.js";

export const isAstra = (url, env) => url.hostname === "astra." + appsSite(env);

const api = new Set([
  "GET me", "POST handback", "POST acts", "GET routes/plan", "GET weather", "POST ride-weather",
  "POST astra-licence", "GET astra-setup", "POST astra-setup", "GET astra-road", "POST astra-road", "POST ride-world", "POST astra",
]);
export function allowsAstraApi(request) {
  const path = new URL(request.url).pathname;
  if (!path.startsWith("/api/fitness/")) return false;
  const action = path.slice("/api/fitness/".length);
  return api.has(request.method + " " + action) || (request.method === "GET" && /^acts\/[A-Za-z0-9_-]{1,40}$/.test(action));
}

const files = new Set([
  "astra-access.js", "astra-home.js", "astra-portrait.js", "astra-handoff.css", "astra-passkeys.js", "astra-qr.js", "astra-qr.css", "qr.js",
  "astra.svg", "astra.webmanifest", "astra-192.png", "astra-512.png", "astra-maskable-512.png", "astra-touch-180.png", "astra-pass.webp", "astra-coast.webp", "styles.css", "interface.css", "alpine.css", "astra-web.css", "astra-licence.css",
  "account.js", "fit.js", "formats.js", "load.js", "reader.js", "rhythm.js", "ride-recorder.js", "ride-hud.js",
  "roof/idb.js", "roof/route-files.js", "routes-geometry.js", "ui.js", "workouts.js",
  "alpine.js", "alpine-course.js", "alpine-desktop.js", "alpine-land.js", "alpine-light.js", "alpine-post.js", "alpine-wgsl.js", "alpine-scene.js", "alpine-mesh.js", "alpine-rider.js", "alpine-scenery.js",
  "astra-web.js", "astra-licence.js", "astra-club.js", "astra-continent.js", "astra-deck.js", "astra-earth.js", "astra-earth-data.js",
  "astra-expeditions.js", "astra-garage.js", "astra-identity.js", "astra-contract.js", "astra-ride-core.js", "astra-review.js", "astra-journeys.js", "astra-peloton.js", "astra-race-rules.js",
  "astra-racing.js", "astra-regulars.js", "astra-planner.js", "astra-return.js", "astra-timing.js", "astra-tv.js", "astra-twin.js",
]);

export async function astraHost(ctx, url) {
  const { request, env } = ctx;
  if (url.pathname.startsWith("/api/")) return allowsAstraApi(request) ? ctx.next() : notFound();
  if (!["GET", "HEAD"].includes(request.method)) return notFound();
  if (url.pathname === "/version") {
    const build = await buildOf(ctx, url, "fitness");
    return new Response(request.method === "HEAD" ? null : JSON.stringify({ app: "astra", build, min: REQUIRED.fitness || null }), {
      status: build ? 200 : 503, headers: { ...FIT_SECURITY, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }
  const page = url.pathname === "/" || url.pathname === "/index.html";
  if (!page && !files.has(url.pathname.slice(1))) return notFound();
  const path = page ? "/fitness/astra/" : url.pathname === "/qr.js" ? "/pigeon/qr.js" : "/fitness" + url.pathname;
  // The immutable asset binding needs no sign-in cookies, auth headers,
  // referrer or query string. Keep conditional requests working.
  const headers = new Headers();
  for (const name of ["If-None-Match", "If-Modified-Since", "Accept-Encoding"])
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  const res = await assets(env).fetch(new Request(new URL(path, url), { method: request.method, headers }));
  // Don't expose a static fallback page or follow asset redirects to a different app.
  if (res.status !== 304 && (res.status !== 200 || page !== /^text\/html\b/i.test(res.headers.get("Content-Type") || ""))) return notFound();
  const out = new Response(res.body, res);
  out.headers.delete("Set-Cookie");
  for (const [key, value] of Object.entries(FIT_SECURITY)) out.headers.set(key, value);
  out.headers.set("Cache-Control", "no-cache");
  return out;
}
