// @ts-check
// The account's own routes, answered the same way by every page on the site that keeps no session of its own (Weather,
// and the account's page at account.inflite.ai): signing in (salt and password, or options and passkey: on
// the account's page only, where every app on the site signs in) and out, and the profile (your photo, name and handle:
// functions/_profile.js). They act only with the site's cookie (functions/_account.js), and only from the page's own
// address (sameOrigin). view(env, u): the account as that page shows it.

import { HttpError, json as pjson, db, issueSession, newChallenge, askRp, clientIp, hex, sha256, readCapped, pace } from "./_pigeon.js";
import { linkOrigin } from "./_email.js";
import { count, SAID } from "./_signincount.js";
import { cookieUser, sameOrigin, withSession, withoutSession, withKnown, saltFor, passwordUser, passkeyUser, tellSignIn } from "./_account.js";
import { qrStart, qrWait, qrTake, qrRefuse, qrLook, qrAnswer } from "./_qrsign.js";
import { setName, setHandle, putPhoto, dropPhoto, photoOf, putPoster, setFocus, posterKey, cleanFocus } from "./_profile.js";

/** @typedef {import("./_account.js").Env} Env */
/** @typedef {import("./_account.js").AccountRow} AccountRow */
/** @typedef {import("./_account.js").SessionAccount} SessionAccount */
/** @typedef {import("./_account.js").JsonBody} JsonBody */
/**
 * What a route's handed: the request, the environment, and waitUntil, for work that goes on after the answer.
 * @typedef {{ request: Request, env: Env, waitUntil: (work: Promise<unknown>) => void }} RouteContext
 */
/**
 * The routes, by method and path ("POST signin/password").
 * @typedef {Record<string, (ctx: RouteContext) => Promise<Response>>} Routes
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
    "POST signin/salt": async ({ request, env }) => { sameOrigin(request); return json({ salt: await saltFor(env, request, (await body(request)).email) }); },
    "POST signin/password": async ({ request, env, waitUntil }) => {
      sameOrigin(request);
      const b = await body(request);
      // (counted, in numbers only, whichever way it goes: functions/_signincount.js)
      const u = await passwordUser(env, request, b, { deleting }).catch((e) => { if (e?.status === 401) waitUntil(count(env, "bad-password")); throw e; });
      waitUntil(count(env, "ok-password"));
      return started(request, env, waitUntil, u, "Password", b.app);
    },
    "POST signin/options": async ({ request, env }) => {
      sameOrigin(request);
      // (asked for as each sign-in card's drawn, for a passkey offered in the keyboard, as well as by the passkey button)
      await pace(env, "pkopt:" + clientIp(request), 150, 15 * 60e3);
      // (which site's passkey to ask for, from what the page says it knows: askRp)
      // (signed in, as when it's to show it's you: the account's own passkeys say)
      const b = await body(request, 4096).catch(() => ({})), user = await cookieUser(request, env).catch(() => null);
      return json({ challenge: await newChallenge(env, "login"), rpId: await /** @type {AskRpFn} */ (askRp)(env, request, b, user) });
    },
    "POST signin/passkey": async ({ request, env, waitUntil }) => {
      sameOrigin(request);
      const b = await body(request);
      const { u } = await passkeyUser(env, request, b, { deleting }).catch((e) => { if (e?.status === 401 || e?.status === 400) waitUntil(count(env, "bad-passkey")); throw e; });
      waitUntil(count(env, "ok-passkey"));
      return started(request, env, waitUntil, u, "Passkey", b.app);
    },
    // (what the sign-in page saw go wrong in the browser, as one of a few words: counted, nothing else kept)
    "POST signin/said": async ({ request, env, waitUntil }) => {
      sameOrigin(request);
      await pace(env, "said:" + clientIp(request), 30, 15 * 60e3);
      const k = String((await body(request, 512).catch(() => /** @type {JsonBody} */ ({}))).kind || "");
      if (SAID.includes(k)) waitUntil(count(env, k));
      return json({ ok: true });
    },
    // signing in on a computer with your phone (functions/_qrsign.js): the computer's QR code, its asking after it till a
    // phone's said yes, and then, once it's said whose account that is is right, its sign-in (though not as having just
    // shown it's you)
    "POST signin/qr": async ({ request, env }) => { sameOrigin(request); return json(await qrStart(env, request)); },
    "POST signin/qr/wait": async ({ request, env }) => { sameOrigin(request); return json(await qrWait(env, request, await body(request))); },
    "POST signin/qr/refuse": async ({ request, env }) => { sameOrigin(request); return json(await qrRefuse(env, request, await body(request))); },
    "POST signin/qr/take": async ({ request, env, waitUntil }) => {
      sameOrigin(request);
      const b = await body(request), r = /** @type {QrTaken} */ (await qrTake(env, request, b));
      if (!r.u) return json(r);
      const response = await started(request, env, waitUntil, r.u, `QR code, from ${r.phone || "your phone"}`, b.app, 0, r.sourceSession).catch((error) => {
        if (error.field === "transfer-ended") return null;
        throw error;
      });
      if (!response) return json({ state: "gone" });
      waitUntil(count(env, "ok-qr"));
      return response;
    },
    // (and the phone that scanned it, signed in: the computer that's asking, then yes with its number, or no)
    "POST qr/look": async ({ request, env }) => { sameOrigin(request); const u = await signedIn(request, env); return json(await qrLook(env, request, u, (await body(request)).code)); },
    "POST qr/answer": async ({ request, env }) => {
      sameOrigin(request);
      const u = await signedIn(request, env), b = await body(request);
      return json(await qrAnswer(env, request, u, b.code, b.num == null ? null : Number(b.num)));
    },
  };
  return {
    ...(signIn ? ins : {}),
    // signing out: the site's sign-in ended (so everywhere it was shared)
    "POST signout": async ({ request, env }) => {
      sameOrigin(request);
      const u = await cookieUser(request, env, false, { deleting: true }), b = await body(request);
      if (u) {
        await (await db(env)).prepare("DELETE FROM pg_sessions WHERE hash = ?").bind(u.sessionHash).run();
        if (onSignOut) await onSignOut(env, u, b);
      }
      return withoutSession(json({ ok: true }), request, env);
    },
    // the profile: your photo (as an image, for this page only), and changes to it, your name and your handle
    "GET me/photo": async ({ request, env }) => {
      const u = await signedIn(request, env), res = await photoOf(env, u.id, { "Cross-Origin-Resource-Policy": "same-origin" });
      return res || json({ error: "No photo." }, 404);
    },
    // (at and focus: the account's page moving what shows of the same photo, its circle cut again from the poster sent
    // at that time, which is kept; refused if that's not the poster now, another app's new photo having replaced it)
    "PUT me/photo": async ({ request, env }) => {
      sameOrigin(request);
      const u = await signedIn(request, env), q = new URL(request.url).searchParams, at = q.get("at"), keep = at ? q.get("focus") || "" : null;
      if (at && Number(at) !== u.poster_at) throw new HttpError(409, "Your photo changed elsewhere. Open it again.");
      const t = await /** @type {PutPhotoFn} */ (putPhoto)(env, u, request, keep);
      return json(await view(env, { ...u, avatar_at: t, ...(at ? { poster_focus: cleanFocus(keep) } : { poster_at: null, poster_focus: null }) }));
    },
    // (the poster: the same photo larger, for the account's page, and the point of it that stays in view)
    "GET me/poster": async ({ request, env }) => {
      const u = await signedIn(request, env), res = await photoOf(env, u.id, { "Cross-Origin-Resource-Policy": "same-origin" }, posterKey);
      return res || json({ error: "No photo." }, 404);
    },
    "PUT me/poster": async ({ request, env }) => {
      sameOrigin(request);
      const u = await signedIn(request, env), focus = new URL(request.url).searchParams.get("focus");
      const t = await putPoster(env, u, request, focus);
      return json(await view(env, { ...u, poster_at: t, poster_focus: cleanFocus(focus) }));
    },
    "PATCH me/poster": async ({ request, env }) => {
      sameOrigin(request);
      const u = await signedIn(request, env), f = await setFocus(env, u, (await body(request, 1024)).focus);
      return json(await view(env, { ...u, poster_focus: f }));
    },
    "DELETE me/photo": async ({ request, env }) => {
      sameOrigin(request);
      const u = await signedIn(request, env);
      await dropPhoto(env, u);
      return json(await view(env, { ...u, avatar_at: null, poster_at: null, poster_focus: null }));
    },
    "PATCH me/profile": async ({ request, env }) => {
      sameOrigin(request);
      const u = await signedIn(request, env), b = await body(request, 4096), now = { ...u };
      if (b.name !== undefined) now.name = await setName(env, u, b.name);
      if (b.handle !== undefined) now.handle = await setHandle(env, u, b.handle);
      return json(await view(env, now));
    },
  };
}
