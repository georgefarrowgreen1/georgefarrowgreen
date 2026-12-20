// @ts-check
// The account's own routes, answered the same way by every page on the site that keeps no session of its own (Weather,
// and the account's page at account.inflite.ai): signing in (salt and password, or options and passkey: on
// the account's page only, where every app on the site signs in) and out, and the profile (your photo, name and handle:
// functions/_profile.js). They act only with the site's cookie (functions/_account.js), and only from the page's own
// address (sameOrigin). view(env, u): the account as that page shows it.

import { HttpError, json as pjson, db, issueSession, newChallenge, askRp, clientIp, hex, sha256, readCapped, pace, requireFresh } from "./_pigeon.js";
import { linkOrigin } from "./_email.js";
import { count, SAID } from "./_signincount.js";
import { cookieUser, sameOrigin, withSession, withoutSession, withKnown, saltFor, passwordUser, passkeyUser, tellSignIn } from "./_account.js";
import { qrStart, qrWait, qrTake, qrRefuse, qrLook, qrAnswer } from "./_qrsign.js";
import { setName, setHandle, putPhoto, dropPhoto, photoOf, putPoster, setFocus, posterKey, cleanFocus } from "./_profile.js";
import { routes } from "./_routes.js";
import { v } from "./_validate.js";

/** @typedef {import("./_account.js").Env} Env */
/** @typedef {import("./_account.js").AccountRow} AccountRow */
/** @typedef {import("./_account.js").SessionAccount} SessionAccount */
/** @typedef {import("./_account.js").JsonBody} JsonBody */
/**
 * What a route's handed: the request, the environment, and waitUntil, for work that goes on after the answer.
 * @typedef {{ request: Request, env: Env, waitUntil: (work: Promise<unknown>) => void }} RouteContext
 */
/**
 * The routes, by method and path ("POST signin/password"), each declared (functions/_routes.js).
 * @typedef {Record<string, import("./_routes.js").Route>} Routes
 */
/**
 * The account as the page shows it (each page's own: functions/_wxacct.js, functions/api/account and others). Handed the
 * session's account, or one with the change just made.
 * @typedef {(env: Env, u: SessionAccount) => unknown} View
 */
/**
 * (a sign-in with the QR code, once a phone's said yes: the account, and the phone's session it came from; else a state)
 * @typedef {{ u?: AccountRow, phone?: string | null, sourceSession?: string | null, state?: string }} QrTaken
 */
/**
 * (functions/_pigeon.js issueSession and askRp, and functions/_profile.js putPhoto: their own files aren't checked, and
 * their last arguments are inferred, from their defaults, to be null only)
 * @typedef {(env: Env, userId: string, request: Request, authAt: number, fromHash?: string | null) => Promise<string>} IssueSessionFn
 * @typedef {(env: Env, request: Request, b?: object, user?: SessionAccount | null) => Promise<string>} AskRpFn
 * @typedef {(env: Env, u: SessionAccount, request: Request, keep?: string | null) => Promise<number>} PutPhotoFn
 */

// (answers about the account: never kept by anything in between, and for this page's own address alone)
export const json = /** @param {unknown} o @param {number} [status] @returns {Response} */ (o, status = 200) => { const r = pjson(o, status); r.headers.set("Cross-Origin-Resource-Policy", "same-origin"); return r; };
// a small JSON object
/**
 * The request's body, a JSON object of at most max bytes, or a 400 (413: too big).
 * @param {Request} request
 * @param {number} [max]
 * @returns {Promise<JsonBody>}
 */
export async function body(request, max = 64 * 1024) {
  const text = new TextDecoder().decode(await readCapped(request, max, "Too big."));
  try { const b = JSON.parse(text || "{}"); if (b && typeof b === "object" && !Array.isArray(b)) return b; } catch (_) {}
  throw new HttpError(400, "Bad request.");
}
/**
 * The cookie's account, or a 401.
 * @param {Request} request
 * @param {Env} env
 * @param {{ deleting?: boolean }} [opts]
 * @returns {Promise<SessionAccount>}
 */
export async function signedIn(request, env, { deleting = false } = {}) {
  const u = await cookieUser(request, env, false, { deleting });
  if (!u) throw new HttpError(401, "Not signed in.", "session");
  return u;
}
// How every app that signs in with the site's cookie checks a route (functions/_routes.js): from the page's own address
// (sameOrigin), signed in (signedIn: 401), shown it's you in the last 10 minutes (requireFresh: 403), and a body as
// body() reads it (a JSON object: 400, 413)
// (functions, so a module that's part of an import ring can declare its routes as it loads: functions/_routes.js)
/** @returns {import("./_routes.js").Guards} */
export function cookieGuards() {
  return {
    origin: sameOrigin,
    session: ({ request, env }, spec) => signedIn(request, env, { deleting: !!spec.deleting }),
    fresh: (u) => requireFresh(u),
    read: body,
  };
}
/**
 * A route of an app that signs in with the site's cookie, declared (functions/_routes.js).
 * @template [B=any]
 * @param {Parameters<ReturnType<typeof routes>>[0] & { body?: { schema?: import("./_validate.js").Schema<B> } }} spec
 * @param {(ctx: import("./_routes.js").Handed<B>, ...rest: any[]) => Promise<Response> | Response} handler
 * @returns {import("./_routes.js").Route}
 */
export function route(spec, handler) { return routes(cookieGuards())(spec, handler); }
// (the bodies these routes take: each field's checked by the code that uses it, in its own words, so named here only)
const EMAIL = v.object({ email: v.unknown(), app: v.unknown() });
const SIGNIN = v.object({ app: v.unknown() });
const QR = v.object({ code: v.unknown(), num: v.unknown(), app: v.unknown() });

// (deleting: an account being deleted signs in here, to keep it: the account's own page; signIn: false for a page
// that doesn't sign in itself, as every app on the site now signs in on the account's page: functions/_handback.js)
/**
 * @param {View} view
 * @param {{ onSignOut?: ((env: Env, u: SessionAccount, b: JsonBody) => unknown) | null, deleting?: boolean, signIn?: boolean }} [opts]
 * @returns {Routes}
 */
export function accountRoutes(view, { onSignOut = null, deleting = false, signIn = true } = {}) {
  // a sign-in done here: the site's, given to the browser, and said to the account's phones and email as the account's,
  // or as the app's it's for, where an app sent you here to sign in (app: "inflight", "weather", "fitness", "markets" or "today")
  // (the session's own token's never given out here: only the cookie's; and the browser's word that it's signed in to
  // this account before, so guessing elsewhere can't hold its password sign-in back: functions/_account.js withKnown)
  // (authAt: when it was shown it's you, now, unless it wasn't: a sign-in from your phone, 0, and no word that the
  // browser's known to this account's password either)
  /**
   * @param {Request} request
   * @param {Env} env
   * @param {RouteContext["waitUntil"]} waitUntil
   * @param {AccountRow} u
   * @param {string} how
   * @param {unknown} app as the request had it
   * @param {number} [authAt]
   * @param {string | null} [sourceSession]
   * @returns {Promise<Response>}
   */
  async function started(request, env, waitUntil, u, how, app, authAt = Date.now(), sourceSession = null) {
    const token = await /** @type {IssueSessionFn} */ (issueSession)(env, u.id, request, authAt, sourceSession), hash = hex(await sha256(token));
    waitUntil(tellSignIn(env, u, request, how, linkOrigin(request), app === "inflight", /** @type {unknown[]} */ (["weather", "fitness", "markets", "today"]).includes(app) ? /** @type {string} */ (app) : null).catch(() => {}));
    const res = await withSession(json(await view(env, { ...u, sessionHash: hash, authAt })), request, env, hash);
    return authAt ? withKnown(res, request, env, u) : res;
  }
  /** @type {Routes} */
  const ins = {
    "POST signin/salt": route({ access: "public", origin: true, body: { schema: EMAIL } }, async ({ request, env, body: b }) => json({ salt: await saltFor(env, request, b.email) })),
    "POST signin/password": route({ access: "public", origin: true, body: { schema: EMAIL } }, async ({ request, env, waitUntil, body: b }) => {
      // (counted, in numbers only, whichever way it goes: functions/_signincount.js)
      const u = await passwordUser(env, request, b, { deleting }).catch((e) => { if (e?.status === 401) waitUntil(count(env, "bad-password")); throw e; });
      waitUntil(count(env, "ok-password"));
      return started(request, env, waitUntil, u, "Password", b.app);
    }),
    // (anyone: signed in, as when it's to show it's you, the account's own passkeys say: looked for, not needed)
    "POST signin/options": route({ access: "public", origin: true, body: { limit: 4096, lazy: true, optional: true } }, async ({ request, env, readBody }) => {
      // (asked for as each sign-in card's drawn, for a passkey offered in the keyboard, as well as by the passkey button)
      await pace(env, "pkopt:" + clientIp(request), 150, 15 * 60e3);
      // (which site's passkey to ask for, from what the page says it knows: askRp)
      const b = /** @type {JsonBody} */ (await readBody()), user = await cookieUser(request, env).catch(() => null);
      return json({ challenge: await newChallenge(env, "login"), rpId: await /** @type {AskRpFn} */ (askRp)(env, request, b, user) });
    }),
    "POST signin/passkey": route({ access: "public", origin: true, body: { schema: SIGNIN } }, async ({ request, env, waitUntil, body: b }) => {
      const { u } = await passkeyUser(env, request, b, { deleting }).catch((e) => { if (e?.status === 401 || e?.status === 400) waitUntil(count(env, "bad-passkey")); throw e; });
      waitUntil(count(env, "ok-passkey"));
      return started(request, env, waitUntil, u, "Passkey", b.app);
    }),
    // (what the sign-in page saw go wrong in the browser, as one of a few words: counted, nothing else kept)
    "POST signin/said": route({ access: "public", origin: true, body: { limit: 512, lazy: true, optional: true, schema: v.object({ kind: v.unknown() }) } }, async ({ request, env, waitUntil, readBody }) => {
      await pace(env, "said:" + clientIp(request), 30, 15 * 60e3);
      const k = String((await readBody()).kind || "");
      if (SAID.includes(k)) waitUntil(count(env, k));
      return json({ ok: true });
    }),
    // signing in on a computer with your phone (functions/_qrsign.js): the computer's QR code, its asking after it till a
    // phone's said yes, and then, once it's said whose account that is is right, its sign-in (though not as having just
    // shown it's you)
    "POST signin/qr": route({ access: "public", origin: true }, async ({ request, env }) => json(await qrStart(env, request))),
    "POST signin/qr/wait": route({ access: "public", origin: true, body: { schema: QR } }, async ({ request, env, body: b }) => json(await qrWait(env, request, b))),
    "POST signin/qr/refuse": route({ access: "public", origin: true, body: { schema: QR } }, async ({ request, env, body: b }) => json(await qrRefuse(env, request, b))),
    "POST signin/qr/take": route({ access: "public", origin: true, body: { schema: QR } }, async ({ request, env, waitUntil, body: b }) => {
      const r = /** @type {QrTaken} */ (await qrTake(env, request, b));
      if (!r.u) return json(r);
      const response = await started(request, env, waitUntil, r.u, `QR code, from ${r.phone || "your phone"}`, b.app, 0, r.sourceSession).catch((error) => {
        if (error.field === "transfer-ended") return null;
        throw error;
      });
      if (!response) return json({ state: "gone" });
      waitUntil(count(env, "ok-qr"));
      return response;
    }),
    // (and the phone that scanned it, signed in: the computer that's asking, then yes with its number, or no)
    "POST qr/look": route({ access: "session", origin: true, body: { schema: QR } }, async ({ request, env, user: u, body: b }) => json(await qrLook(env, request, u, b.code))),
    "POST qr/answer": route({ access: "session", origin: true, body: { schema: QR } }, async ({ request, env, user: u, body: b }) => json(await qrAnswer(env, request, u, b.code, b.num == null ? null : Number(b.num)))),
  };
  return {
    ...(signIn ? ins : {}),
    // signing out: the site's sign-in ended (so everywhere it was shared)
    // (anyone: signed in or not, the browser's sign-in is ended; its own, an account being deleted's too. Looked for
    // before the body's read, so lazy)
    "POST signout": route({ access: "public", origin: true, body: { lazy: true } }, async ({ request, env, readBody }) => {
      const u = await cookieUser(request, env, false, { deleting: true }), b = /** @type {JsonBody} */ (await readBody());
      if (u) {
        await (await db(env)).prepare("DELETE FROM pg_sessions WHERE hash = ?").bind(u.sessionHash).run();
        if (onSignOut) await onSignOut(env, u, b);
      }
      return withoutSession(json({ ok: true }), request, env);
    }),
    // the profile: your photo (as an image, for this page only), and changes to it, your name and your handle
    "GET me/photo": route({ access: "session" }, async ({ env, user: u }) => {
      const res = await photoOf(env, u.id, { "Cross-Origin-Resource-Policy": "same-origin" });
      return res || json({ error: "No photo." }, 404);
    }),
    // (at and focus: the account's page moving what shows of the same photo, its circle cut again from the poster sent
    // at that time, which is kept; refused if that's not the poster now, another app's new photo having replaced it)
    // (the photo's the body itself, read by putPhoto)
    "PUT me/photo": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
      const q = new URL(request.url).searchParams, at = q.get("at"), keep = at ? q.get("focus") || "" : null;
      if (at && Number(at) !== u.poster_at) throw new HttpError(409, "Your photo changed elsewhere. Open it again.");
      const t = await /** @type {PutPhotoFn} */ (putPhoto)(env, u, request, keep);
      return json(await view(env, { ...u, avatar_at: t, ...(at ? { poster_focus: cleanFocus(keep) } : { poster_at: null, poster_focus: null }) }));
    }),
    // (the poster: the same photo larger, for the account's page, and the point of it that stays in view)
    "GET me/poster": route({ access: "session" }, async ({ env, user: u }) => {
      const res = await photoOf(env, u.id, { "Cross-Origin-Resource-Policy": "same-origin" }, posterKey);
      return res || json({ error: "No photo." }, 404);
    }),
    "PUT me/poster": route({ access: "session", origin: true }, async ({ request, env, user: u }) => {
      const focus = new URL(request.url).searchParams.get("focus");
      const t = await putPoster(env, u, request, focus);
      return json(await view(env, { ...u, poster_at: t, poster_focus: cleanFocus(focus) }));
    }),
    "PATCH me/poster": route({ access: "session", origin: true, body: { limit: 1024, schema: v.object({ focus: v.unknown() }) } }, async ({ env, user: u, body: b }) => {
      const f = await setFocus(env, u, b.focus);
      return json(await view(env, { ...u, poster_focus: f }));
    }),
    "DELETE me/photo": route({ access: "session", origin: true }, async ({ env, user: u }) => {
      await dropPhoto(env, u);
      return json(await view(env, { ...u, avatar_at: null, poster_at: null, poster_focus: null }));
    }),
    "PATCH me/profile": route({ access: "session", origin: true, body: { limit: 4096, schema: v.object({ name: v.unknown(), handle: v.unknown() }) } }, async ({ env, user: u, body: b }) => {
      const now = { ...u };
      if (b.name !== undefined) now.name = await setName(env, u, b.name);
      if (b.handle !== undefined) now.handle = await setHandle(env, u, b.handle);
      return json(await view(env, now));
    }),
  };
}
