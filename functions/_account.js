// @ts-check
// The one account (inflite.ai's, and the home page's at georgefarrowgreen.com): the same email, password and passkeys in every app on it, and one
// sign-in shared by them all in a browser.
//
// You sign in on the account's own page (account.<site>), and only there: each app sends you there to sign in, and is
// handed the sign-in back (functions/_handback.js). A sign-in starts a session (pg_sessions: functions/_pigeon.js) and
// gives it to the browser as a cookie for the whole site as well: HttpOnly (no page's own script can read it),
// SameSite=Lax, and Secure. So signed in for one app, you're signed in to the others in that browser, and signing out
// of any of them ends the session for them all. The cookie carries a token of its own for the session (site_hash), not
// the session's bearer token: it opens nothing of Chat's. An app that keeps its own copy of the session (Chat's
// bearer token, for its keys and its messages) carries on with that; with none, it gets one only from a hand-back,
// which brings what unlocks its key; one that keeps nothing (Weather) asks with the cookie each time, for its own things
// only, and only from its own pages (sameOrigin). The cookie's only given in answer to a sign-in from the site's own
// pages: a sign-in another site sends in your browser (with its own account) can't sign the browser in.
//
// (A web app added to an iPhone's Home Screen keeps cookies of its own, apart from Safari's and from other such apps,
// so there each app is signed in to separately, the account's page opening inside it to do it; with a passkey, that's
// one tap.)
//
// ACCOUNT_SITE in the environment: tests, which stand in a site of their own (gfg.test), over plain http.

import { HttpError, db, sha256, hex, b64url, clientIp, clientNet, limit, waitText, serverSecret, sessionUser, checkClientData, verifyAssertion, EMAIL_RE, SESSION_TTL, SESSION_MAX, randomToken,
  safeEqual, deviceOf, regionOf, accountPage, pace } from "./_pigeon.js";
import { emailReady, emailBody, sendEmail, ukTime, linkOrigin } from "./_email.js";
import { proofOk } from "./_atrest.js";
import { pushTo } from "./_notify.js";
import { siteName, cfOf } from "./_sites.js";
import { logEvent } from "./_activity.js";
import { identityOrigin } from "./_identity.js";

// The types the server's sign-in and account code is checked against (.tools/tests/tsconfig.server.json): types only,
// in comments, so nothing here changes what runs. (Only the fields this code reads: a binding or a column not here
// isn't one it uses.)
/**
 * A row as D1 gives it: column names to their values.
 * @typedef {Record<string, any>} Row
 */
/**
 * D1's prepared statement, as far as this code uses it.
 * @typedef {object} D1PreparedStatement
 * @property {(...values: unknown[]) => D1PreparedStatement} bind
 * @property {() => Promise<Row | null>} first
 * @property {() => Promise<{ results: Row[] }>} all
 * @property {() => Promise<unknown>} run
 */
/**
 * D1, the database (env.DB, through functions/_pigeon.js db).
 * @typedef {object} D1Database
 * @property {(query: string) => D1PreparedStatement} prepare
 * @property {(statements: D1PreparedStatement[]) => Promise<unknown[]>} batch
 */
/**
 * R2, as far as this code uses it (deleting a profile's photos).
 * @typedef {object} R2Bucket
 * @property {(keys: string | string[]) => Promise<void>} delete
 */
/**
 * The server's environment: the bindings and settings these files read themselves (the rest of it goes on, untouched,
 * to the helpers they call).
 * @typedef {object} Env
 * @property {D1Database} [DB] the database (read by functions/_pigeon.js db)
 * @property {R2Bucket} [BIO_R2] profile photos (functions/_accounts.js)
 * @property {string} [ACCOUNT_SITE] tests only: the site they stand in (gfg.test), over plain http
 */
/**
 * An account: its row of pg_users, as far as this code reads it.
 * @typedef {object} AccountRow
 * @property {string} id
 * @property {string} email
 * @property {number | null} [email_ok] when the email was confirmed (null: not yet)
 * @property {string} name
 * @property {string} handle
 * @property {string} salt
 * @property {string} proof_hash
 * @property {number | null} [pw_at] when its password was last set
 * @property {number | null} [delete_at] when it's to be deleted (null: it isn't)
 * @property {string | null} [email_change_id] the current email's revision
 * @property {number | null} [avatar_at]
 * @property {number | null} [poster_at]
 * @property {string | null} [poster_focus]
 */
/**
 * An account as a session finds it (functions/_pigeon.js sessionUser), with the cookie it was found by (token).
 * @typedef {AccountRow & { sessionHash: string, siteHash?: string | null, authAt: number, token?: string }} SessionAccount
 */
/**
 * A passkey: its row of pg_passkeys, as far as this code reads it.
 * @typedef {object} PasskeyRow
 * @property {string} id
 * @property {string} user_id
 */
/**
 * A request's JSON body (functions/_accountapi.js body): an object, whatever its fields hold, so each is checked as used.
 * @typedef {Record<string, unknown>} JsonBody
 */
/**
 * A sign-in with a password: the email, and the proof the phone worked out from the password.
 * @typedef {{ email?: unknown, proof?: unknown, app?: unknown }} PasswordBody
 */
/**
 * A sign-in with a passkey: its id, and its answer to the challenge (checked by functions/_pigeon.js).
 * @typedef {{ id?: unknown, app?: unknown }} PasskeyBody
 */
/** @typedef {{ name: string, attrs: string }} CookieOf */
/** @typedef {{ label: string, url: string }} MailButton */
/** @typedef {[string, string] | [string, string, string]} MailRow (what, the value, and its icon) */
/** @typedef {{ tone?: string, lead?: string, text: string }} MailNotice */
/**
 * What an email about the account says (accountMail).
 * @typedef {object} AccountMailOptions
 * @property {string} [icon]
 * @property {string} [title]
 * @property {string} line
 * @property {string | false} [after] false: no second line
 * @property {string} subject
 * @property {MailRow[]} [rows]
 * @property {string} [to]
 * @property {MailButton | null} [button]
 * @property {[string, string]} [pill]
 * @property {MailNotice} [notice]
 * @property {string} [footer]
 * @property {number} [expiresAt]
 * @property {boolean} [when]
 */
/**
 * (functions/_email.js emailBody and sendEmail, as accountMail calls them: their own files aren't checked, so what
 * they're inferred to take is too narrow)
 * @typedef {(o: { origin?: string, icon?: string, brand: string, title?: string, preheader?: string, button?: MailButton | null,
 *   pill?: [string, string], notice?: MailNotice, footer?: string, expiresAt?: number, lines: string[], rows: MailRow[] }) => { text: string, html: string }} EmailBodyFn
 * @typedef {(env: Env, mail: { to: string, subject: string, text: string, html: string, brand: string }, opts?: object) => Promise<unknown>} SendEmailFn
 */
/**
 * (and functions/_pigeon.js sessionUser and functions/_activity.js logEvent, whose last arguments are inferred, from their
 * defaults, to be null only)
 * @typedef {(env: Env, token: string, inflight?: boolean, site?: boolean, request?: Request | null) => Promise<SessionAccount>} SessionUserFn
 * @typedef {(env: Env, userId: string, kind: string, request: Request, detail?: string | null) => Promise<unknown>} LogEventFn
 */

// The cookie: for the whole of the site the address is on (inflite.ai, for every app; georgefarrowgreen.com, for the
// home page: functions/_sites.js), production's or the tests'; for that address alone anywhere else (a preview's,
// localhost). (The two sites' cookies are two sign-ins: one's carried to the other by a hop, functions/_hop.js)
// (Secure on the sites' own addresses whatever the request came over; plain only for local tests over http)
/**
 * @param {Request} request
 * @param {Env} env
 * @returns {CookieOf}
 */
function cookieOf(request, env) {
  const u = new URL(request.url), site = siteName(u.hostname, env), whole = !!site;
  const secure = u.protocol === "https:" || (whole && !env?.ACCOUNT_SITE);
  return { name: secure ? "__Secure-account" : "account", attrs: `Path=/${whole ? `; Domain=${site}` : ""}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}` };
}
// (two of them, one set by a page elsewhere on the site for a narrower path to fix a sign-in on you: neither's used)
/**
 * The sign-in's cookie's token, if the request carries one (and only one) that's well formed; else null.
 * @param {Request} request
 * @param {Env} env
 * @returns {string | null}
 */
export function cookieToken(request, env) {
  const { name } = cookieOf(request, env), /** @type {string[]} */ found = [];
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const i = part.indexOf("="); if (i < 0) continue;
    if (part.slice(0, i).trim() === name) found.push(part.slice(i + 1).trim());
  }
  return found.length === 1 && /^[A-Za-z0-9_-]{20,100}$/.test(found[0]) ? found[0] : null;
}
// A response that signs the browser in to the site: the session (sessionHash) given a cookie token of its own, but only
// in answer to the app's own pages (the browser says where a request's from; sure: known otherwise, as by a bearer token
// a page of another site couldn't send)
/**
 * @param {Response} res
 * @param {Request} request
 * @param {Env} env
 * @param {string} sessionHash
 * @param {boolean} [sure]
 * @returns {Promise<Response>}
 */
export async function withSession(res, request, env, sessionHash, sure = false) {
  if (!sure && request.headers.get("Origin") !== new URL(request.url).origin && !identityOrigin(request)) return res;
  const token = randomToken(32);
  await /** @type {D1Database} */ (await db(env)).prepare("UPDATE pg_sessions SET site_hash = ? WHERE hash = ?").bind(hex(await sha256(token)), sessionHash).run();
  return withCookie(res, request, env, token);
}
// (the cookie itself, renewed: token, the cookie's own)
/**
 * @param {Response} res
 * @param {Request} request
 * @param {Env} env
 * @param {string} token
 * @returns {Response}
 */
export function withCookie(res, request, env, token) {
  const { name, attrs } = cookieOf(request, env);
  res.headers.append("Set-Cookie", `${name}=${token}; ${attrs}; Max-Age=${Math.floor(SESSION_TTL / 1000)}`);
  return markWrote(res, request, env);
}
// A mark that this browser has just changed its sign-in (made one, renewed it, or shown it's you again), for a minute:
// until then its requests ask the main copy of the database who's signed in, never a nearby one that may not have the
// change yet (functions/_pigeon.js sessionUser). For the whole site, as the sign-in's cookie is.
export const WROTE = "ifl_rw";
/**
 * @param {Response} res
 * @param {Request} request
 * @param {Env} env
 * @returns {Response}
 */
export function markWrote(res, request, env) {
  const { attrs } = cookieOf(request, env);
  res.headers.append("Set-Cookie", `${WROTE}=1; ${attrs}; Max-Age=60`);
  return res;
}
/**
 * @param {Response} res
 * @param {Request} request
 * @param {Env} env
 * @returns {Response}
 */
export function withoutSession(res, request, env) {
  const { name, attrs } = cookieOf(request, env);
  res.headers.append("Set-Cookie", `${name}=; ${attrs}; Max-Age=0`);
  return res;
}
// The account the browser's signed in to on the site, from its cookie (null if none, or if it's ended). (inflight: asked
// by Chat, so a day of it; another app's use keeps the sign-in going without counting as Chat's)
// An account being deleted (functions/api/account) is signed in only on its own page, to keep it (deleting).
/**
 * @param {Request} request
 * @param {Env} env
 * @param {boolean} [inflight]
 * @param {{ deleting?: boolean }} [opts]
 * @returns {Promise<SessionAccount | null>}
 */
export async function cookieUser(request, env, inflight = false, { deleting = false } = {}) {
  const token = cookieToken(request, env);
  if (!token) return null;
  try { const u = await /** @type {SessionUserFn} */ (sessionUser)(env, token, inflight, true, request); u.token = token; return u.delete_at && !deleting ? null : u; }
  // (capturedAccount: the session's fine, but it's another account's than the page was opened for: functions/_pigeon.js)
  catch (e) { if (e instanceof HttpError && e.status === 401 && !/** @type {HttpError & { capturedAccount?: boolean }} */ (e).capturedAccount) return null; throw e; }
}
// (said only to someone who's shown it's their account)
/**
 * @param {AccountRow} u one being deleted (its delete_at set)
 * @returns {never}
 */
function refuseDeleting(u) {
  const on = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "Europe/London" }).format(/** @type {number} */ (u.delete_at));
  throw new HttpError(403, `This account is being deleted on ${on}. To keep it, sign in at auth.inflite.ai.`, "deleting");
}
// A request that acts on the cookie's account must come from the app's own pages (the browser says where from): a
// page elsewhere on the site would send the cookie too
/**
 * Throws a 403 unless the request came from the app's own pages.
 * @param {Request} request
 * @returns {void}
 */
export function sameOrigin(request) {
  const o = request.headers.get("Origin");
  if ((!o || o !== new URL(request.url).origin) && !identityOrigin(request)) throw new HttpError(403, "That request didn't come from this app.");
}

// The salt for an email's password (public input to the stretching on the phone). Unknown emails get a stable made-up
// one, so this can't be used to find out who has an account.
/**
 * @param {Env} env
 * @param {Request} request
 * @param {unknown} email as the request had it
 * @returns {Promise<string>}
 */
export async function saltFor(env, request, email) {
  await pace(env, "salt:" + clientIp(request), 60, 15 * 60e3);
  email = String(email || "").trim().toLowerCase();
  const u = await /** @type {D1Database} */ (await db(env)).prepare("SELECT salt FROM pg_users WHERE email = ?").bind(email).first();
  const fake = await sha256(`${await serverSecret(env)}|salt|${email}`);       // (worked out either way, so the time taken says nothing)
  // (one in eight in the older form, as an account from before Argon2id still has: so that form says nothing either)
  return u ? u.salt : (fake[16] < 32 ? "" : "a2:") + b64url(fake.slice(0, 16));
}
// A device that's signed in to an account on its page before (its password or a passkey) keeps a word saying so: a
// cookie for the whole site, as the sign-in's own is, one for each account (named by its email's hash, so signing in to
// another account on the same device doesn't take its place), good only for that account and its password as they are
// now (the email's hash, an id of the device's own, and a MAC of both with the account's id and when its password was
// set, under the server's secret: once the password's changed or reset, or the account's gone, every word given before
// counts for nothing). Its wrong passwords count against it alone, not the account as a whole. (The whole site's, so a
// word given on the account's page, as the password or email's changed there, is the sign-in page's too, where
// passwords are signed in with. One from before, the sign-in page's alone (__Host-: old), still counts there till then.)
const emailKey = /** @param {string} email @returns {Promise<string>} */ async (email) => hex(await sha256(email)).slice(0, 32);
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} em the email's hash (emailKey)
 * @returns {{ name: string, old: string | null, attrs: string }}
 */
function knownOf(request, env, em) {
  const site = siteName(new URL(request.url).hostname, env), secure = cookieOf(request, env).name.startsWith("__Secure-"), tail = `known-${em.slice(0, 8)}`;
  return { name: !secure ? tail : site ? `__Secure-${tail}` : `__Host-${tail}`, old: secure && site ? `__Host-${tail}` : null,
    attrs: `Path=/${site ? `; Domain=${site}` : ""}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}` };
}
/**
 * @param {Env} env
 * @param {string} em
 * @param {string} id the device's
 * @param {AccountRow} u
 * @returns {Promise<string>}
 */
async function knownMac(env, em, id, u) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(await serverSecret(env)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`known-device|${em}|${id}|${u.id}|${u.pw_at || ""}`)))).slice(0, 32);
}
// (a response to a sign-in to the account u, its row as it is now, with the word given to the browser: a new one each
// time, kept a year)
/**
 * @param {Response} res
 * @param {Request} request
 * @param {Env} env
 * @param {AccountRow} u
 * @returns {Promise<Response>}
 */
export async function withKnown(res, request, env, u) {
  const em = await emailKey(u.email), id = randomToken(12), { name, attrs } = knownOf(request, env, em);
  res.headers.append("Set-Cookie", `${name}=${em}.${id}.${await knownMac(env, em, id, u)}; ${attrs}; Max-Age=${Math.floor(SESSION_MAX / 1000)}`);
  return res;
}
// (the device's id, if the browser has the word for the account u, whose email's hash is em; else null)
/**
 * @param {Request} request
 * @param {Env} env
 * @param {string} em
 * @param {AccountRow} u
 * @returns {Promise<string | null>}
 */
async function knownHere(request, env, em, u) {
  const { name, old } = knownOf(request, env, em);
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const i = part.indexOf("="), k = i < 0 ? "" : part.slice(0, i).trim();
    if (k !== name && k !== old) continue;
    const [e, id, mac] = part.slice(i + 1).trim().split(".");
    if (e === em && /^[A-Za-z0-9_-]{16}$/.test(id || "") && safeEqual(mac || "", await knownMac(env, em, id, u))) return id;
  }
  return null;
}
// The account an email and its password's proof are for, or a 401 (with the same limits wherever it's tried). One being
// deleted only where it can be kept (deleting).
/**
 * @param {Env} env
 * @param {Request} request
 * @param {PasswordBody} b
 * @param {{ deleting?: boolean }} [opts]
 * @returns {Promise<AccountRow>}
 */
export async function passwordUser(env, request, b, { deleting = false } = {}) {
  const email = String(b.email || "").trim().toLowerCase();
  // (an account's wrong passwords are counted by network, so addresses from one network can't lock its password sign-in)
  // (every try from an address counts towards a ceiling only, 30 in 15 minutes, which also caps a burst sent all at once:
  // so a family, an office or a phone signing in again and again isn't held back for getting it right; only its wrong
  // ones count against it, below)
  const net = clientNet(request), ip = clientIp(request), D = /** @type {D1Database} */ (await db(env)), well = EMAIL_RE.test(email);
  // (the account looked up beside the address's count, not after it: one trip to the database fewer)
  const [, u] = /** @type {[unknown, AccountRow | null]} */ (await Promise.all([limit(env, "login:" + ip, 30, 15 * 60e3), well ? D.prepare("SELECT * FROM pg_users WHERE email = ?").bind(email).first() : null]));
  if (!well) throw new HttpError(401, "That email or password isn’t right.");
  // Only wrong passwords count against an account, and only from where they were tried: 30 an hour
  // from one address holds that address back, and only a spread-out guessing (300 an hour, from
  // many addresses at once) holds back the account itself, and then only on devices that haven't
  // signed in to it before. One that has (its word: withKnown) counts its own wrong tries instead,
  // 10 an hour, so guessing elsewhere can't lock you out there, and a word that's stolen is worth
  // no more than one more network. And 30 wrong ones an hour from one address, whatever accounts
  // they're for, hold that address back from all of them. (A passkey's never held back by any of this.)
  const em = await emailKey(email), now0 = Date.now();
  // (the account first, as a word's good only for it as it is)
  const here = "loginacct:" + em + ":" + hex(await sha256(net)).slice(0, 16), acct = "loginacct:" + em, dev = u && await knownHere(request, env, em, u);
  const /** @type {[string, number][]} */ holds = [[here, 30], ["loginip:" + ip, 30], dev ? ["loginacct:dev:" + em + ":" + dev, 10] : [acct, 300]];
  // (the three counts read in one look, and said in this order)
  const { results: kept = [] } = await D.prepare("SELECT key, count, reset_at FROM pg_limits WHERE key IN (?, ?, ?)").bind(...holds.map(([key]) => key)).all();
  for (const [key, max] of holds) {
    const held = kept.find((r) => r.key === key);
    const wait = held && waitText(held.reset_at - now0);
    if (held && held.reset_at > now0 && held.count >= max) throw new HttpError(429, key === acct ? `Too many tries for this account. Try again in ${wait}, or sign in with a passkey.` : `Too many tries. Try again in ${wait}.`);
  }
  if (!u || !(await proofOk(env, b.proof, u.proof_hash))) {
    await Promise.all(holds.map(([key, max]) => limit(env, key, max, 60 * 60e3).catch(() => {})));
    throw new HttpError(401, "That email and password don’t match an account.");
  }
  if (u.delete_at && !deleting) refuseDeleting(u);
  return u;
}
// The account a passkey's answer signs in to: { u, cred }, or a 401
/**
 * @param {Env} env
 * @param {Request} request
 * @param {PasskeyBody} b
 * @param {{ deleting?: boolean }} [opts]
 * @returns {Promise<{ u: AccountRow, cred: PasskeyRow }>}
 */
export async function passkeyUser(env, request, b, { deleting = false } = {}) {
  // (the count, the challenge and the passkey side by side, not one after another: each is a trip to the database)
  const D = /** @type {D1Database} */ (await db(env));
  const [, , cred] = /** @type {[unknown, unknown, PasskeyRow | null]} */ (await Promise.all([limit(env, "pklogin:" + clientIp(request), 20, 15 * 60e3), checkClientData(env, request, b, "webauthn.get", "login"),
    D.prepare("SELECT * FROM pg_passkeys WHERE id = ?").bind(String(b.id || "")).first()]));
  if (!cred) throw new HttpError(401, "This passkey isn’t linked to an account any more.", "unknownpasskey");
  if (!(await verifyAssertion(cred, request, b, env))) throw new HttpError(401, "The passkey signature didn’t check out.");
  const u = /** @type {AccountRow | null} */ (await D.prepare("SELECT * FROM pg_users WHERE id = ?").bind(cred.user_id).first());
  if (!u) throw new HttpError(401, "This account no longer exists.");
  if (u.delete_at && !deleting) refuseDeleting(u);
  return { u, cred };
}

// An email about the account (its sign-ins, password, passkeys, email, keeping it): from "Account", in the account's
// look, whichever app it happened in. To the account's email once it's confirmed, or to another address (to). A send
// that fails is said (as to an admin, explain), so callers that don't mind catch it. (when: false, for a link, which
// needs no time it happened: confirming, a reset, keeping it)
// (notice: a box in its own colour, for what mustn't be missed: { tone, lead, text }; footer: a quiet line under it;
// after: false, no second line)
/**
 * @param {Env} env
 * @param {Pick<AccountRow, "name" | "handle" | "email" | "email_ok">} u
 * @param {AccountMailOptions} mail
 * @param {string} [origin]
 * @param {object} [opts] (functions/_email.js sendEmail's)
 * @returns {Promise<boolean>} whether it was sent (false: email's not set up, or there's nowhere to send it)
 */
export async function accountMail(env, u, { icon = "shield", title, line, after, subject, rows = [], to, button, pill, notice, footer, expiresAt, when = true }, origin, opts) {
  if (!emailReady(env) || (!to && !u.email_ok)) return false;
  const { text, html } = /** @type {EmailBodyFn} */ (emailBody)({ origin, icon, brand: "account", title, preheader: line, button, pill, notice, footer, expiresAt,
    lines: /** @type {string[]} */ ([`Hi ${String(u.name).trim().split(/\s+/)[0]}, ${line}`, after ?? "If this wasn’t you, tap below straight away."].filter(Boolean)),
    rows: [["Account", `@${u.handle}`], ...rows, .../** @type {MailRow[]} */ (when ? [["When", ukTime(Date.now())]] : [])] });
  await /** @type {SendEmailFn} */ (sendEmail)(env, { to: to || u.email, subject, text, html, brand: "account" }, opts);
  return true;
}

// Where a request came from, for an email's details: "iPhone · Bristol, UK" (the device, then the town and country as
// Cloudflare has them: often the nearest big town, never closer), or as much as is known
const /** @type {Record<string, string | undefined>} */ SHORT = { "United Kingdom": "UK", "United States": "US", "United Arab Emirates": "UAE" };
/**
 * @param {Request} request
 * @returns {string}
 */
export function placeOf(request) {
  const cf = cfOf(request), country = regionOf(cf.country), city = String(cf.city || "").slice(0, 60);
  return [city, SHORT[country] || country].filter(Boolean).join(", ");
}
export const whereFrom = /** @param {Request} request @returns {string} */ (request) => [deviceOf(request), placeOf(request)].filter(Boolean).join(" · ") || "Not known";

// "This wasn't me", on every email about a change to the account: a link (good for 7 days, until it's used) to a page
// that signs out every device and sends a reset link to the account's email (functions/api/account POST secure). It
// needs nothing but the link: all it can do is lock the account down for its owner, and the reset goes only to them.
export const LINK_TTL = 7 * 24 * 3600e3;
/**
 * @param {Env} env
 * @param {Pick<AccountRow, "id">} u
 * @param {string} kind
 * @param {string | null} [data] (JSON)
 * @returns {Promise<string>} the link's token
 */
export async function oneLink(env, u, kind, data = null) {
  const token = randomToken(32), D = /** @type {D1Database} */ (await db(env)), t = Date.now();
  await D.batch([
    D.prepare("DELETE FROM pg_onelinks WHERE expires_at < ?").bind(t),
    D.prepare("INSERT INTO pg_onelinks (hash, user_id, kind, data, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)").bind(hex(await sha256(token)), u.id, kind, data, t, t + LINK_TTL),
  ]);
  return token;
}
// Recovery links carry the address and revision they apply to. The recovery transaction consumes them.
/**
 * @param {D1Database} D
 * @param {string} token
 * @param {string} kind
 * @returns {Promise<{ row: Row, data: { email: string, revision: string | null } } | null>}
 */
export async function recoveryLink(D, token, kind) {
  const hash = hex(await sha256(token));
  const row = await D.prepare("SELECT * FROM pg_onelinks WHERE hash = ? AND kind = ? AND used_at IS NULL AND expires_at >= ?")
    .bind(hash, kind, Date.now()).first();
  if (!row) return null;
  let data;
  try { data = JSON.parse(row.data); } catch (_) { return null; }
  if (typeof data?.email !== "string" || !EMAIL_RE.test(data.email) || (data.revision !== null && typeof data.revision !== "string")) return null;
  return { row, data };
}
/**
 * @param {Env} env
 * @param {AccountRow} u
 * @param {Request} request
 * @returns {Promise<MailButton | null>}
 */
export async function secureButton(env, u, request) {
  // (email_ok null, not confirmed: null > 0 is false)
  if (!emailReady(env) || !u.email || !(/** @type {number} */ (u.email_ok) > 0)) return null;
  const token = await oneLink(env, u, "secure", JSON.stringify({ email: u.email, revision: u.email_change_id ?? null }));
  return { label: "This wasn’t me", url: `${accountPage(request, env)}/#secure=${token}` };
}

// "A new sign-in", to the account's phones (in Chat, as Chat says it, with where to sign it out) and by email,
// from the account, saying which app it was in (or for, signed in on the account's page for an app: inflight, or
// forApp "weather", "fitness", "markets" or "today")
// Only for a device the account hasn't seen: one without the account's signed word that it's been signed in here before
// (withKnown), so your own phones don't send one every time and the one that matters stands out.
/**
 * @param {Env} env
 * @param {AccountRow} u
 * @param {Request} request
 * @param {string} how
 * @param {string} [origin]
 * @param {boolean} [inflight]
 * @param {string | null} [forApp]
 * @returns {Promise<boolean>} whether it was said (false: a device the account knows)
 */
export async function tellSignIn(env, u, request, how, origin, inflight = true, forApp = null) {
  await /** @type {LogEventFn} */ (logEvent)(env, u.id, "signin", request, how);
  if (u.email && (await knownHere(request, env, await emailKey(u.email), u).catch(() => null))) return false;
  const device = deviceOf(request) || "a new phone";
  // (where: the country the sign-in came from, as Cloudflare has it, or as InFlite's hub passed it on: functions/_sites.js cfOf)
  let where = regionOf(cfOf(request).country);
  if (/^(United|Netherlands|Philippines|Czech|Bahamas|Gambia|Maldives|Seychelles|Marshall|Solomon|Central African|Dominican)/.test(where)) where = "the " + where;
  const on = `${device}${where ? ` in ${where}` : ""}`, account = inflight ? "Your Chat account" : "Your account";
  await pushTo(env, u.id, { title: "New sign-in", body: `${account} was signed in on ${on}. Not you? ${inflight ? "Sign it out in Privacy & Security." : "Change your password."}`, tag: "signin", url: "/pigeon/#account" }).catch(() => {});
  const host = new URL(request.url).hostname;
  const app = inflight ? "Chat" : forApp === "weather" || host.startsWith("weather.") ? "Weather" : forApp === "fitness" || host.startsWith("fitness.") ? "Fitness" : forApp === "markets" || host.startsWith("finance.") ? "Markets" : forApp === "today" ? "Today" : "Account page";
  const button = await secureButton(env, u, request);
  if (!button) return true;
  // (the device in the title, where it was in the pill: the words and the details don't say them again)
  const place = placeOf(request), dev = deviceOf(request);
  await accountMail(env, u, { title: dev ? `New sign-in on ${dev}` : "A new sign-in", subject: `New sign-in${dev ? ` on ${dev}` : ""}${place ? ` in ${place.split(",")[0]}` : ""}`,
    ...(place ? { pill: ["pin", place] } : {}),
    line: "a new device signed in to your InFlite account.",
    after: "If you don’t recognise this sign-in, use the button below to sign out every device and choose a new password.",
    rows: [["Signed in to", app, "grid"], ["How", how]], footer: "We only email when a device we don’t recognise signs in.",
    button }, origin || linkOrigin(request)).catch(() => {});
  return true;
}
