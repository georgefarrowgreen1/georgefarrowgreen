// Standalone Astra only. Access tokens stay in memory. A trusted web device
// gets an origin-bound HttpOnly cookie, while the native app uses Keychain.
import { HttpError, hex, limit, pace, sha256 } from "./_pigeon.js";
import { json } from "./_accountapi.js";
import { astraAccount, changeAstraPassword, exactFields, hashAstraSession, licenceDB, verifyAstraSession } from "./_astra-licence.js";

const routes = new Set(["trust", "refresh", "forget", "devices", "revoke-device", "password", "logout"]);
export const isAstraAccess = action => routes.has(action);

const webOrigin = "https://astra.inflite.ai", macOrigin = "https://fitness.inflite.ai";
const day = 86400e3;
const cookieName = "__Host-astra-trusted";
const cookie = (value, until) => cookieName + "=" + value + "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=" +
  Math.max(0, Math.floor((until - Date.now()) / 1000));
const secret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const trustedHash = async token => hex(await sha256("astra-only-refresh-v1:" + token));
const denied = () => new HttpError(401, "Sign in to Astra again.", "session");
const invalid = () => new HttpError(400, "Check the device request.");

function readCookie(request) {
  if (new URL(request.url).origin !== webOrigin) return "";
  const entries = (request.headers.get("Cookie") || "").split(";").map(v => v.trim())
    .filter(v => v.startsWith(cookieName + "="));
  return entries.length === 1 ? entries[0].slice(cookieName.length + 1) : "";
}

function native(request, value) {
  // Other Fitness origins, including the hub and legacy hosts, cannot set a
  // trust cookie. The native path must not return a secret to web content.
  const site = request.headers.get("Sec-Fetch-Site");
  const mac = value.client === "mac", origin = mac ? macOrigin : webOrigin;
  if (!mac && value.client !== "web") throw invalid();
  if (mac && (request.headers.has("Cookie") || site !== null || request.headers.has("Sec-Fetch-Mode"))) throw invalid();
  if (request.method !== "POST" || new URL(request.url).origin !== origin ||
      request.headers.get("Origin") !== origin || (site && site !== "same-origin"))
    throw new HttpError(403, "Open Astra to manage saved sign-ins.");
  return mac;
}

function remembered(mac, result, refreshToken, expiresAt) {
  if (mac) return json({ ...result, refreshToken, expiresAt });
  const response = json({ ...result, expiresAt });
  response.headers.set("Set-Cookie", cookie(refreshToken, expiresAt));
  return response;
}

function done(clear) {
  const response = json({ ok: true });
  if (clear) response.headers.set("Set-Cookie", cookie("", 0));
  return response;
}

const active = `SELECT s.digest FROM fx_astra_sessions s JOIN fx_astra_riders r ON r.id=s.rider
  JOIN fx_astra_licences l ON l.id=r.licence WHERE s.digest=? AND s.expires_at>? AND l.revoked_at IS NULL`;

async function trust(env, value, request) {
  exactFields(value, ["action", "token", "client"]);
  const mac = native(request, value), user = await verifyAstraSession(env, value.token);
  const refresh = secret(), expires = Date.now() + 30 * day;
  const D = await licenceDB(env);
  // A QR session cannot extend its own lifetime. Opt-in is available only
  // immediately after signing in, never from a restored access token.
  const grant = D.prepare(`UPDATE fx_astra_clients SET refresh_hash=?,trusted_until=?,client=?,
    label=CASE WHEN ? THEN 'Astra for Mac' ELSE label END,allow_trust=0
    WHERE access_digest IN (${active}) AND allow_trust=1 AND refresh_hash IS NULL
    AND access_digest IN (SELECT digest FROM fx_astra_sessions WHERE expires_at>?)`)
    .bind(await trustedHash(refresh), expires, value.client, mac ? 1 : 0, user.sessionDigest,
      Date.now(), Date.now() + day - 10 * 60e3);
  // A browser has one slot. Replacing it retires the previous browser grant,
  // without ending a different rider's active session in another tab.
  const old = !mac && readCookie(request);
  const result = old ? (await D.batch([
    grant,
    D.prepare(`UPDATE fx_astra_clients SET refresh_hash=NULL,trusted_until=NULL
      WHERE client='web' AND refresh_hash=? AND changes()=1`).bind(await trustedHash(old)),
  ]))[0] : await grant.run();
  if (!result.meta.changes) throw new HttpError(409, "Sign in again to trust this device.");
  return remembered(mac, { trusted: true }, refresh, expires);
}

async function refresh(env, value, request) {
  const mac = native(request, value);
  exactFields(value, mac ? ["action", "client", "refreshToken"] : ["action", "client"]);
  const previous = mac ? value.refreshToken : readCookie(request);
  const valid = typeof previous === "string" && /^[a-f0-9]{64}$/.test(previous);
  if (!valid) {
    if (value.action === "forget" && !mac) return done(true);
    throw denied();
  }
  const D = await licenceDB(env), old = await trustedHash(previous);
  if (value.action === "forget") {
    // A failed local Keychain write must be able to cancel persistence
    // without also ending the ride. Explicit logout ends the whole device.
    await D.prepare("UPDATE fx_astra_clients SET refresh_hash=NULL,trusted_until=NULL WHERE refresh_hash=? AND client=?")
      .bind(old, value.client).run();
    return done(!mac);
  }
  const token = secret(), next = secret(), now = Date.now();
  const session = await hashAstraSession(token), hash = await trustedHash(next);
  // Rotate exactly once. On a lost race, never emit a cookie deletion that
  // could overwrite the winner's new cookie. Existing tabs stay signed in.
  const results = await D.batch([
    D.prepare(`UPDATE fx_astra_clients SET refresh_hash=?,seen_at=?
      WHERE refresh_hash=? AND client=? AND trusted_until>? AND access_digest IN
      (SELECT s.digest FROM fx_astra_sessions s JOIN fx_astra_riders r ON s.rider=r.id
       JOIN fx_astra_licences l ON l.id=r.licence WHERE l.revoked_at IS NULL)`)
      .bind(hash, now, old, value.client, now),
    D.prepare(`INSERT INTO fx_astra_sessions(digest,rider,expires_at)
      SELECT ?,s.rider,MIN(?,c.trusted_until) FROM fx_astra_clients c JOIN fx_astra_sessions s ON s.digest=c.access_digest
      WHERE c.refresh_hash=? AND changes()=1`).bind(session, now + day, hash),
    D.prepare(`INSERT INTO fx_astra_clients(access_digest,id,client,label,seen_at,allow_trust)
      SELECT ?,id,client,label,?,0 FROM fx_astra_clients WHERE refresh_hash=? AND changes()=1`)
      .bind(session, now, hash),
    D.prepare(`SELECT r.id,r.handle,c.trusted_until FROM fx_astra_clients c JOIN fx_astra_sessions s ON s.digest=c.access_digest
      JOIN fx_astra_riders r ON r.id=s.rider WHERE c.refresh_hash=? AND changes()=1`).bind(hash),
    D.prepare(`DELETE FROM fx_astra_sessions WHERE expires_at<=? AND digest IN
      (SELECT access_digest FROM fx_astra_clients WHERE refresh_hash IS NULL AND id=
       (SELECT id FROM fx_astra_clients WHERE refresh_hash=?))`).bind(now, hash),
  ]);
  const user = results[3].results[0];
  if (!user) throw denied();
  return remembered(mac, { id: user.id, handle: user.handle, token }, next, user.trusted_until);
}

async function devices(env, value) {
  exactFields(value, ["action", "token"]);
  const { id, sessionDigest } = await verifyAstraSession(env, value.token);
  const D = await licenceDB(env), now = Date.now();
  const { results } = await D.prepare(`SELECT c.id,c.label,c.client,MAX(c.seen_at) AS lastUsed,
      MAX(c.access_digest=?) AS current, COALESCE(MAX(c.trusted_until)>?,0) AS trusted,
      MAX(MAX(s.expires_at,COALESCE(c.trusted_until,0))) AS expiresAt
    FROM fx_astra_clients c JOIN fx_astra_sessions s ON s.digest=c.access_digest
    WHERE s.rider=? AND (s.expires_at>? OR c.trusted_until>?) AND EXISTS(${active})
    GROUP BY c.id ORDER BY current DESC,lastUsed DESC,c.id`)
    .bind(sessionDigest, now, id, now, now, sessionDigest, now).all();
  if (!results.length) throw denied();
  return json({ devices: results.map(row => ({ ...row, current: !!row.current, trusted: !!row.trusted })) });
}

async function revoke(env, value) {
  exactFields(value, ["action", "token", "id"]);
  const others = value.id === "others";
  if (!others && (typeof value.id !== "string" || !/^[a-f0-9]{32}$/.test(value.id))) throw invalid();
  const { id, sessionDigest } = await verifyAstraSession(env, value.token);
  const D = await licenceDB(env);
  // Current-device sign-out goes through logout so its saved credential clears.
  const target = others ? "" : "AND c.id=?";
  const result = await D.prepare(`DELETE FROM fx_astra_sessions WHERE rider=? AND EXISTS(${active})
    AND digest IN (SELECT c.access_digest FROM fx_astra_clients c WHERE
      c.id<>(SELECT id FROM fx_astra_clients WHERE access_digest=?) ${target})`)
    .bind(id, sessionDigest, Date.now(), sessionDigest, ...(others ? [] : [value.id])).run();
  if (!others && !result.meta.changes) throw new HttpError(404, "That device is unavailable.");
  return done(false);
}

async function matchesCookie(env, request, value) {
  const saved = readCookie(request);
  if (!saved || typeof value.token !== "string" || !/^[a-f0-9]{64}$/.test(value.token)) return false;
  const D = await licenceDB(env);
  return !!await D.prepare(`SELECT 1 FROM fx_astra_clients WHERE refresh_hash=?
    AND id=(SELECT id FROM fx_astra_clients WHERE access_digest=?)`)
    .bind(await trustedHash(saved), await hashAstraSession(value.token)).first();
}

export async function astraAccess(env, value, ip, request) {
  const { action } = value;
  const net = hex(await sha256("astra-device:" + ip));
  if (action === "refresh" || action === "trust" || action === "forget")
    await limit(env, "astra:device:" + net, 120, 15 * 60e3);
  else await pace(env, "astra:manage:" + net, 1200, 3600e3);
  if (action === "trust") return trust(env, value, request);
  if (action === "refresh" || action === "forget") return refresh(env, value, request);
  if (action === "devices") return devices(env, value);
  if (action === "revoke-device") return revoke(env, value);
  if (action !== "password" && action !== "logout") throw invalid();
  const clear = await matchesCookie(env, request, value);
  if (action === "password") await changeAstraPassword(env, value, ip);
  else await astraAccount(env, value, ip);
  return done(clear);
}
