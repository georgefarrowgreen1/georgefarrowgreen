// @ts-check
// Who may edit the site's home page: its owner, which is the site's admin account (functions/api/pigeon adminOf), signed
// in on the site as for every app (the cookie for the whole site: functions/_account.js). There's no password of its own
// any more. A change must come from the site's own pages (sameOrigin): another page on the site would send the cookie too.
import { HttpError } from "./_pigeon.js";
import { cookieUser, cookieToken, sameOrigin } from "./_account.js";
import { adminOf, ADMIN_LOOK } from "./api/pigeon/[[path]].js";

/** @typedef {import("./_account.js").Env} Env */
/** @typedef {import("./_account.js").SessionAccount} SessionAccount */
/**
 * The site's owner, its admin account (functions/api/pigeon adminOf), as far as this code reads it.
 * @typedef {{ id: string }} Owner
 */
/**
 * Who's asking: the account the browser's signed in to (null: no one), and whether it's the owner's (only ever, so, with
 * an account).
 * @typedef {{ u: SessionAccount, owner: true } | { u: SessionAccount | null, owner: false }} Visitor
 */

// The account the browser's signed in to, and whether it's the owner's: { u, owner } (u null when no one is)
// (who the owner is, kept a minute by each copy of the server, and asked for alongside the visitor, not after)
let /** @type {{ at: number, v: Owner | null }} */ ownerMemo = { at: 0, v: null };
const ownerNow = /** @param {Env} env @returns {Promise<Owner | null>} */ async (env) => {
  if (ownerMemo.v && Date.now() - ownerMemo.at < 60e3) return ownerMemo.v;
  const v = /** @type {Owner | null} */ (await adminOf(env).catch(() => null));
  if (v) ownerMemo = { at: Date.now(), v };
  return v;
};
/**
 * @param {Request} request
 * @param {Env} env
 * @returns {Promise<Visitor>}
 */
export async function visitor(request, env) {
  if (!cookieToken(request, env)) return { u: null, owner: false };      // (no one signed in: nothing to look up)
  const [u, admin] = await Promise.all([cookieUser(request, env), ownerNow(env)]);
  if (!u) return { u: null, owner: false };
  return { u, owner: !!admin && admin.id === u.id };
}
// (a change to the page needs the owner to have shown it's them in the last 12 hours, as Admin's lists do: a phone left
// signed in, or a sign-in handed over from an app, doesn't do. The page sends them to the account's page for it first)
export const ownerFresh = /** @param {{ authAt?: number } | null | undefined} u @returns {boolean} */ (u) => Date.now() - (u?.authAt || 0) < ADMIN_LOOK;
// The owner, or a 403 (write: a change, which must come from the site's own pages)
/**
 * @param {Request} request
 * @param {Env} env
 * @param {boolean} [write]
 * @returns {Promise<SessionAccount>}
 */
export async function requireOwner(request, env, write = true) {
  const { u, owner } = await visitor(request, env);
  if (!owner) throw new HttpError(403, u ? "Only the site’s owner can change this." : "Sign in to change this.");
  if (write) {
    sameOrigin(request);
    if (!ownerFresh(u)) throw new HttpError(403, "Confirm it’s you on your account page first.", "reauth");
  }
  return u;
}
// An answer for an error a request ran into (an HttpError says what; anything else is the server's)
/**
 * @param {unknown} e
 * @returns {Response}
 */
export function failed(e) {
  if (e instanceof HttpError) return json({ error: e.message, field: e.field }, e.status);
  throw e;
}

/**
 * @param {unknown} body
 * @param {number} [status]
 * @param {Record<string, string>} [extraHeaders]
 * @returns {Response}
 */
export function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    // (never kept by a cache unless a route says it may: some are the owner's alone)
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extraHeaders },
  });
}
