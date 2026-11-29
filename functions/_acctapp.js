// The account's own page, at account.inflite.ai: your georgefarrowgreen.com account, the one every app on the
// site signs in with (functions/_account.js), in one place: your profile, your apps, your password, passkeys and
// signed-in devices, and deleting the account. Its files are in account/, served at the address's root; its API is
// /api/account/ (functions/api/account/[[path]].js), answered only here. A few files it shares with the rest of the
// site: the password stretching (pigeon/crypto.js and argon2.js, so a password's stretched the same way everywhere) and
// the apps' icons.

import { notFound } from "./_app.js";
import { versionResponse } from "./_version.js";

import { oldApp } from "./_sites.js";
import { assets } from "./_min.js";
import { fastSignIn } from "./_signinfast.js";
import { AUTH_LOADING } from "../account/auth-frame.js";
import { identityPrefix } from "./_identity.js";
import { publicApp } from "./_canonical.js";
import { HIVE_ACCOUNT_SERVICE_PATHS } from "./_hive-compat.js";
export const ACCOUNT_HOST = "account.inflite.ai";
// (ACCOUNT_HOST in the environment: tests, which run the address on local names, a comma between them)
// (and its old address on georgefarrowgreen.com, whose pages go on to the new one, but whose API still answers what was
// set up there: a page left open, Strava's hook, the Health shortcut: functions/_middleware.js movedOn)
export const isAccount = (url, env) => (env.ACCOUNT_HOST || ACCOUNT_HOST).split(",").includes(url.hostname) || oldApp(url.hostname, env) === "account";
// The sign-in page, at auth.inflite.ai: every way into the account (signing in, with a passkey, a password or your
// phone; making one; a new password; Continue as, for an app) happens there, and only there, for every app on the
// site, and the way out of it ends there (signed out, said so); account.inflite.ai is the account once you're in. One
// address that ever asks for a password, so it's the one to look for; a page that asks for nothing else, with nothing
// on it from anyone else (no photos but your own, no other site's API, no camera). The same files as the account's
// page, which knows which it is by its address (account/app.js AUTH), and the sign-in half of its API (functions/api/
// account AUTH_ROUTES). The site's sign-in cookie is the whole site's (inflite.ai), so signed in here is signed in
// there; and so is the passwords' word that this device has signed in before, so one given there, as the password's
// changed, counts here (functions/_account.js withKnown). (AUTH_HOST in the environment: tests.)
export const AUTH_HOST = "auth.inflite.ai";
export const isAuth = (url, env) => (env.AUTH_HOST || AUTH_HOST).split(",").includes(url.hostname);

export const ACCT_SECURITY = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://email.inflite.ai; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; object-src 'none'",
  // (the camera for this page alone: scanning a computer's QR code to sign it in, app.js scanView)
  "Permissions-Policy": "geolocation=(), microphone=(), camera=(self)",
  "Referrer-Policy": "same-origin",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains; preload",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};
// (the sign-in page's: its own API alone, and no camera)
export const AUTH_SECURITY = { ...ACCT_SECURITY,
  "Content-Security-Policy": ACCT_SECURITY["Content-Security-Policy"].replace(" https://email.inflite.ai", ""),
  "Permissions-Policy": "geolocation=(), microphone=(), camera=()",
};
// what it shares with the rest of the site: its address here → where it's kept
const SHARED = { "/crypto.js": "/pigeon/crypto.js", "/argon2.js": "/pigeon/argon2.js", "/argon2w.js": "/pigeon/argon2w.js", "/qr.js": "/pigeon/qr.js", "/jsqr.js": "/pigeon/jsqr.js", "/formats.js": "/fitness/formats.js", "/fit.js": "/fitness/fit.js", "/workouts.js": "/fitness/workouts.js", "/apps/inflight.png": "/pigeon/icon-180.png", "/apps/weather.png": "/weather/icon-180.png", "/apps/fitness.png": "/fitness/icon-180.png", "/apps/markets.png": "/markets/icon-180.png", "/apps/mail.png": "/account/mail-icon.png", "/apps/today.png": "/account/today-icon.png" };
const PAGE = /^\/account\/(index\.html)?$/;
// The page's script and styles, and every module the script brings in, stamped with what's in them as sent (?v=: a
// module's own imports stamped in turn), as Chat's are (functions/_app.js): so the page always runs the files it
// was made with, whatever a browser kept from before, and the stamped files are kept for good. (The page itself is
// never kept, and opened afresh if the browser brings back one it kept: account/app.js; a script asked for unstamped
// isn't kept at all.)
const FOREVER = "public, max-age=31536000, immutable";
const IMPORT_RE = /\b(from\s*|import\()"\.\/([\w.-]+\.js)"/g;
const where = (name) => SHARED["/" + name] || "/account/" + name;
const stampOf = async (text) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
// (worked out again each minute: just after a deploy the files can briefly be last version's. Kept from when it's begun,
// so the files are read side by side, not one by one, and one that two others bring in is read once, with one stamp;
// one that couldn't be read is tried again next time)
const stampsByStore = new WeakMap();
const pendingByRequest = new WeakMap();
function fingerprint(ctx, url, name) {
  const store = ctx.env.ASSETS;
  let stamps = stampsByStore.get(store);
  if (!stamps) stampsByStore.set(store, stamps = new Map());
  const hit = stamps.get(name);
  if (hit && Date.now() - hit.at < 60_000) return hit.value;
  // Concurrent document requests can end independently. Share only completed
  // fingerprints across them, and deduplicate outstanding reads within each one.
  let pending = pendingByRequest.get(ctx.request);
  if (!pending) pendingByRequest.set(ctx.request, pending = new Map());
  if (!pending.has(name)) pending.set(name, (async () => {
    const r = await assets(ctx.env).fetch(new Request(new URL(where(name), url)));
    if (!r.ok) return "";
    const value = await stampOf(await asSent(ctx, url, name, await r.text()));
    stamps.set(name, {at: Date.now(), value});
    return value;
  })());
  return pending.get(name);
}
// a file as sent: a module with its imports stamped (each by its address here: crypto.js's argon2.js is this page's)
async function asSent(ctx, url, name, text) {
  if (!name.endsWith(".js")) return text;
  const deps = [...new Set([...text.matchAll(IMPORT_RE)].map((m) => m[2]))], vs = await Promise.all(deps.map((d) => fingerprint(ctx, url, d)));
  const seen = new Map(deps.map((d, i) => [d, vs[i]]));
  return text.replace(IMPORT_RE, (m, how, dep) => (seen.get(dep) ? `${how}"./${dep}?v=${seen.get(dep)}"` : m));
}
async function stamped(ctx, url, html) {
  const refs = [...new Set([...html.matchAll(/(?:src|href)="([\w.-]+\.(?:js|css))"/g)].map((m) => m[1]))];
  const vs = await Promise.all(refs.map((f) => fingerprint(ctx, url, f)));
  refs.forEach((f, i) => { if (vs[i]) html = html.replaceAll(`"${f}"`, `"${f}?v=${vs[i]}"`); });
  return html;
}

export async function accountHost(ctx, url) {
  const prefix = identityPrefix(ctx.request);
  // Only human documents move. API calls, static resources, OAuth callbacks and
  // authenticated service requests keep working at their historical origins.
  const dest = ctx.request.headers.get("Sec-Fetch-Dest"), document = dest ? dest === "document" : /text\/html/i.test(ctx.request.headers.get("Accept") || "");
  if (["auth.inflite.ai", "account.inflite.ai"].includes(url.hostname) && !prefix && ctx.request.headers.get("X-Hub-Ok") !== "1" && /^(GET|HEAD)$/.test(ctx.request.method) && document && ["/", "/index.html", "/go"].includes(url.pathname)) {
    const home = url.hostname === "account.inflite.ai" && url.pathname !== "/go"
      ? new URL("/settings/account", publicApp("account", ctx.env, ctx.request)).href
      : publicApp(isAuth(url, ctx.env) ? "auth" : "account", ctx.env, ctx.request);
    return new Response(null, { status: 308, headers: { Location: home + (url.pathname === "/index.html" ? "/" : url.pathname) + url.search, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  }
  if (url.pathname.startsWith("/api/")) return url.pathname.startsWith("/api/account/") || (url.hostname === ACCOUNT_HOST && HIVE_ACCOUNT_SERVICE_PATHS.has(url.pathname)) ? ctx.next() : notFound();
  // (its version as deployed, the sign-in page's too, for the updater every app shares: functions/_version.js)
  if (url.pathname === "/version") return versionResponse(ctx, url, "account");
  // (an app's sign-in, already signed in to the site: straight back to it, no page in between: functions/_signinfast.js)
  if (url.pathname === "/go" && isAuth(url, ctx.env)) return fastSignIn(ctx, url);
  // an address from the site's own copy, on the new host: the same place, at the root
  if (url.pathname === "/account" || url.pathname.startsWith("/account/")) { const to = new URL(url); to.pathname = url.pathname.slice(8) || "/"; return Response.redirect(to.href, 301); }
  const path = SHARED[url.pathname] || "/account" + (url.pathname === "/index.html" ? "/" : url.pathname);
  const res = await assets(ctx.env).fetch(new Request(new URL(path, url), ctx.request));
  const type = res.headers.get("content-type") || "";
  // (anything else that comes back as a page is the site's home page, served as a fallback)
  if (res.status === 200 && type.includes("text/html") && !PAGE.test(path)) return notFound();
  // (and one that isn't anything: the site's own page for that is the site's, not the account's)
  if (res.status === 404) return notFound();
  const head = ctx.request.method === "HEAD", name = url.pathname.slice(1);
  const page = res.status === 200 && PAGE.test(path), script = res.status === 200 && /^[\w.-]+\.(js|css)$/.test(name);
  // (the sign-in page runs its own copy of the script, made from the account's with what only the account's page draws
  // left out: about half as much to fetch and read. .tools/minify.mjs signinPage; functions/_min.js sends app.js itself
  // should that copy be out of date)
  const html = page && !head ? await res.text() : null;
  const authHtml = page && !head && isAuth(url, ctx.env) ? html.replace('src="app.js"', 'src="signin.js"')
    .replace('<main id="main"', '<main id="main" class="signin-main"')
    .replace(/<!-- account-loading:start -->[\s\S]*?<!-- account-loading:end -->/, AUTH_LOADING) : html;
  let body = head ? null : page ? await stamped(ctx, url, authHtml) : script ? await asSent(ctx, url, name, await res.text()) : res.body;
  if (prefix && page && body) body = body.replaceAll('src="/inflite.svg', `src="${prefix}/inflite.svg`).replaceAll('https://account.inflite.ai/', 'https://inflite.ai/account/');
  if (prefix && !head && name === "manifest.webmanifest" && res.ok) {
    const manifest = JSON.parse(await res.text());
    manifest.start_url = manifest.scope = prefix + "/";
    manifest.icons = (manifest.icons || []).map(icon => ({ ...icon, src: prefix + icon.src }));
    body = JSON.stringify(manifest);
  }
  const out = new Response(body, res);
  for (const [k, v] of Object.entries(isAuth(url, ctx.env) ? AUTH_SECURITY : ACCT_SECURITY)) out.headers.set(k, v);
  if (page || script || (prefix && name === "manifest.webmanifest")) { out.headers.delete("content-length"); out.headers.delete("etag"); }
  // (the asset service's own preload hints name the files unstamped: each would be fetched again, and could be a copy kept from before)
  if (page) out.headers.delete("Link");
  // (a stamped file kept only when it's what was asked for: just after a deploy the old one can come under the new stamp)
  const want = script && url.searchParams.get("v"), v = want && (head ? await fingerprint(ctx, url, name) : await stampOf(body));
  if (res.status === 200) out.headers.set("Cache-Control", page ? "no-store" : script ? (want && want === v ? FOREVER : "no-store")
    : /\.(png|svg)$/.test(path) ? "public, max-age=86400" : "private, no-cache");
  return out;
}
