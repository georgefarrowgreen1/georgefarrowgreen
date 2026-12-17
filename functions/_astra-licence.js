// Independent Astra identities. These records and bearer tokens never create
// an InFlite identity, session or cookie, or grant access to InFlite data.
import { tablesOnce } from "./_fitness.js";
import { HttpError, hex, limit, pace, safeEqual, sha256 } from "./_pigeon.js";

const randomHex = (bytes = 16) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const digest = async (scope, value) => hex(await sha256("astra-only-" + scope + "-v1:" + value));
export const hashAstraSession = token => digest("session", token);
const idPattern = /^[a-f0-9]{32}$/;
const denied = () => new HttpError(401, "Sign in to Astra again.", "session");
const badCredentials = () => new HttpError(401, "Check your Astra handle and password.");
const badSignup = () => new HttpError(400, "Check your licence key or choose a different Astra handle.");
const badKey = () => new HttpError(400, "Check your Astra licence key.");
const badRecovery = () => new HttpError(400, "Check your Astra handle and recovery code.");
const day = 24 * 3600e3;

async function make(D) {
  await D.batch([
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_licences (
      id TEXT PRIMARY KEY NOT NULL, digest TEXT UNIQUE, issued_at INTEGER NOT NULL,
      claimed_at INTEGER, revoked_at INTEGER
    )`),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_astra_issued ON fx_astra_licences(issued_at DESC, id DESC)"),
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_riders (
      id TEXT PRIMARY KEY NOT NULL, handle TEXT UNIQUE NOT NULL,
      licence TEXT NOT NULL UNIQUE REFERENCES fx_astra_licences(id) ON DELETE CASCADE,
      salt TEXT NOT NULL, password TEXT NOT NULL, created_at INTEGER NOT NULL
    )`),
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_sessions (
      digest TEXT PRIMARY KEY NOT NULL, rider TEXT NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    )`),
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_recovery (
      rider TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      digest TEXT NOT NULL UNIQUE
    )`),
    // One row per access session. Tabs restored with the same trusted key share
    // a public device id, but only the original row holds the rotating digest.
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_clients (
      access_digest TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_sessions(digest) ON DELETE CASCADE,
      id TEXT NOT NULL, client TEXT NOT NULL, label TEXT NOT NULL, seen_at INTEGER NOT NULL,
      allow_trust INTEGER NOT NULL, refresh_hash TEXT UNIQUE, trusted_until INTEGER
    )`),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_astra_client_group ON fx_astra_clients(id)"),
    D.prepare("CREATE UNIQUE INDEX IF NOT EXISTS fx_astra_client_trust ON fx_astra_clients(id) WHERE refresh_hash IS NOT NULL"),
    D.prepare(`INSERT INTO fx_astra_clients(access_digest,id,client,label,seen_at,allow_trust)
      SELECT digest,lower(hex(randomblob(16))),'session','Astra session',expires_at-86400000,0
      FROM fx_astra_sessions s WHERE NOT EXISTS (SELECT 1 FROM fx_astra_clients c WHERE c.access_digest=s.digest)`),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_astra_expiry ON fx_astra_sessions(expires_at)"),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_astra_devices ON fx_astra_sessions(rider)"),
  ]);
}
export const licenceDB = env => tablesOnce(env, "astra_licences", make);

function publicRow(row) {
  return {
    id: row.id, source: "key", issuedAt: row.issued_at, claimedAt: row.claimed_at, revokedAt: row.revoked_at,
    status: row.revoked_at != null ? "revoked" : row.claimed_at != null ? "active" : "available",
    rider: row.handle ? { handle: row.handle } : null,
  };
}

// Record only the public row ID. The previous statement and its audit
// record succeed or roll back together, including concurrent revocations.
function audit(D, action, id) {
  return D.prepare("INSERT INTO pg_admin_log(at,action,target,detail) SELECT ?,?,NULL,? WHERE changes()>0")
    .bind(Date.now(), action, id);
}

export async function issueAstra(env) {
  const D = await licenceDB(env);
  const id = randomHex(), code = randomHex().toUpperCase(), issued = Date.now();
  await D.batch([
    D.prepare("INSERT INTO fx_astra_licences(id,digest,issued_at) VALUES(?,?,?)")
      .bind(id, await digest("licence", code), issued),
    audit(D, "astra-issued", id),
  ]);
  return {
    key: "ASTRA-" + code.match(/.{4}/g).join("-"),
    licence: publicRow({ id, issued_at: issued, claimed_at: null, revoked_at: null }),
  };
}

export async function listAstra(env, before) {
  if (before !== null && !idPattern.test(before)) throw new HttpError(400, "Choose a valid page.");
  const D = await licenceDB(env);
  const cursor = before ? "WHERE (l.issued_at,l.id)<(SELECT issued_at,id FROM fx_astra_licences WHERE id=?)" : "";
  const query = D.prepare(`SELECT l.id,l.issued_at,l.claimed_at,l.revoked_at,r.handle
    FROM fx_astra_licences l LEFT JOIN fx_astra_riders r ON r.licence=l.id
    ${cursor} ORDER BY l.issued_at DESC,l.id DESC LIMIT 101`);
  const { results } = await (before ? query.bind(before) : query).all();
  return { licences: results.slice(0, 100).map(publicRow), more: results.length > 100 };
}

export async function revokeAstra(env, id) {
  if (typeof id !== "string" || !idPattern.test(id)) throw new HttpError(400, "Choose an Astra licence.");
  const D = await licenceDB(env);
  const [changed] = await D.batch([
    D.prepare("UPDATE fx_astra_licences SET revoked_at=?,digest=NULL WHERE id=? AND revoked_at IS NULL").bind(Date.now(), id),
    audit(D, "astra-revoked", id),
    D.prepare("DELETE FROM fx_astra_recovery WHERE rider=(SELECT id FROM fx_astra_riders WHERE licence=?)").bind(id),
    D.prepare("DELETE FROM fx_astra_sessions WHERE rider=(SELECT id FROM fx_astra_riders WHERE licence=?)").bind(id),
  ]);
  if (!changed.meta.changes) throw new HttpError(409, "That Astra licence was already revoked.");
}

const enc = new TextEncoder();
async function passwordHash(password, salt) {
  // Workers' Web Crypto caps PBKDF2 at 100,000 iterations per derivation.
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", iterations: 100000, salt: enc.encode("astra-only-v1:" + salt),
  }, key, 256);
  return hex(new Uint8Array(bits));
}

export function exactFields(value, fields) {
  if (Object.keys(value).length !== fields.length || !fields.every(k => Object.hasOwn(value, k)))
    throw new HttpError(400, "Check the Astra request.");
}

const validPassword = password => typeof password === "string" && password.length >= 12 &&
  password.length <= 128 && !/[\ud800-\udfff]/u.test(password);
const limitHandle = async (env, handle) =>
  limit(env, "astra:auth:name:" + await digest("handle", handle), 12, 15 * 60e3);

function codeHash(value, recovery = false) {
  const fail = recovery ? badRecovery : badKey;
  if (typeof value !== "string" || value.length > 96 || !/^[a-zA-Z0-9 -]+$/.test(value)) throw fail();
  const normalized = value.replace(/[ -]/g, "").toUpperCase();
  const prefix = recovery ? "ASTRAR" : "ASTRA", code = normalized.slice(prefix.length);
  if (!normalized.startsWith(prefix) || !/^[A-F0-9]{32}$/.test(code)) throw fail();
  return digest(recovery ? "recovery" : "licence", code);
}

async function newRecovery() {
  const code = randomHex().toUpperCase();
  return { recoveryCode: "ASTRA-R-" + code.match(/.{4}/g).join("-"), hash: await digest("recovery", code) };
}

async function checkKey(env, value) {
  exactFields(value, ["action", "key"]);
  const hash = await codeHash(value.key), D = await licenceDB(env);
  if (!await D.prepare("SELECT 1 FROM fx_astra_licences WHERE digest=? AND claimed_at IS NULL AND revoked_at IS NULL")
    .bind(hash).first()) throw badKey();
  return { available: true };
}

// An existing account can generate its first code without a migration. Compare
// the code we read before the slow password check, so concurrent renewals
// cannot silently invalidate one another. Check the session again at commit.
async function renew(env, value) {
  exactFields(value, ["action", "token", "password"]);
  const { token, password } = value;
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw denied();
  const D = await licenceDB(env), session = await hashAstraSession(token);
  const active = `FROM fx_astra_sessions s JOIN fx_astra_riders r ON r.id=s.rider
    JOIN fx_astra_licences l ON l.id=r.licence LEFT JOIN fx_astra_recovery c ON c.rider=r.id
    WHERE s.digest=? AND s.expires_at>? AND l.revoked_at IS NULL`;
  const rider = await D.prepare("SELECT r.handle,r.salt,r.password,c.digest " + active).bind(session, Date.now()).first();
  if (!rider) throw denied();
  await limitHandle(env, rider.handle);
  if (!validPassword(password) || !safeEqual(await passwordHash(password, rider.salt), rider.password))
    throw new HttpError(400, "Check your current Astra password.");
  const { recoveryCode, hash } = await newRecovery();
  const change = await D.prepare(`INSERT INTO fx_astra_recovery(rider,digest)
    SELECT r.id,? ${active} AND r.password=? AND c.digest IS ?
    ON CONFLICT(rider) DO UPDATE SET digest=excluded.digest`)
    .bind(hash, session, Date.now(), rider.password, rider.digest).run();
  if (!change.meta.changes) throw new HttpError(409, "Your Astra access changed. Check your session and try again.");
  return { recoveryCode };
}

// A trusted device may outlive its original access token. Keep the expired
// anchor while it holds an unexpired refresh credential. Access checks always
// inspect the short session expiry independently of device trust.
function cleanup(D) {
  const now = Date.now();
  return D.prepare(`DELETE FROM fx_astra_sessions WHERE digest IN
    (SELECT s.digest FROM fx_astra_sessions s LEFT JOIN fx_astra_clients c ON c.access_digest=s.digest
     WHERE s.expires_at<=? AND (c.trusted_until IS NULL OR c.trusted_until<=?)
     ORDER BY s.expires_at LIMIT 100)`).bind(now, now);
}

function registerDevice(D, session, request, qr = false) {
  const ua = request?.headers.get("User-Agent") || "";
  const platform = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android"
    : /Windows/.test(ua) ? "Windows" : /Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "";
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox|FxiOS/.test(ua) ? "Firefox"
    : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
  const mac = /Astra\/|Astra for Mac/.test(ua) && !browser;
  const label = qr ? "QR sign-in" : mac ? "Astra for Mac" : [browser, platform].filter(Boolean).join(" on ") || "Astra session";
  return D.prepare(`INSERT INTO fx_astra_clients(access_digest,id,client,label,seen_at,allow_trust)
    SELECT digest,?,?,?,?,? FROM fx_astra_sessions WHERE digest=?`)
    .bind(randomHex(), mac ? "mac" : browser ? "web" : "session", label, Date.now(), qr ? 0 : 1, session);
}

// The proof must be consumed once, for this rider, immediately before insertion.
export async function startAstraSession(env, id, claim, maxExpiry, request) {
  const D = await licenceDB(env), token = randomHex(32), session = await hashAstraSession(token);
  const now = Date.now(), qr = maxExpiry !== undefined;
  if (qr && (!Number.isSafeInteger(maxExpiry) || maxExpiry <= now)) throw denied();
  const results = await D.batch([
    cleanup(D), claim,
    D.prepare(`INSERT INTO fx_astra_sessions(digest,rider,expires_at)
      SELECT ?,r.id,? FROM fx_astra_riders r JOIN fx_astra_licences l ON l.id=r.licence
      WHERE r.id=? AND l.revoked_at IS NULL AND changes()=1`).bind(session, Math.min(now + day, maxExpiry ?? Infinity), id),
    registerDevice(D, session, request, qr),
    D.prepare("SELECT handle FROM fx_astra_riders WHERE id=? AND changes()=1").bind(id),
  ]);
  const handle = results.at(-1).results[0]?.handle;
  if (!handle) throw denied();
  return { id, handle, token };
}

export async function verifyAstraSession(env, token) {
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw denied();
  const D = await licenceDB(env), sessionDigest = await hashAstraSession(token), now = Date.now();
  const rider = await D.prepare(`SELECT r.id,r.handle,c.seen_at FROM fx_astra_sessions s
    JOIN fx_astra_riders r ON r.id=s.rider JOIN fx_astra_licences l ON l.id=r.licence
    LEFT JOIN fx_astra_clients c ON c.access_digest=s.digest
    WHERE s.digest=? AND s.expires_at>? AND l.revoked_at IS NULL`).bind(sessionDigest, now).first();
  if (!rider) throw denied();
  if (rider.seen_at < now - 5 * 60e3)
    await D.prepare("UPDATE fx_astra_clients SET seen_at=? WHERE access_digest=? AND seen_at<?").bind(now, sessionDigest, now - 5 * 60e3).run();
  return { id: rider.id, handle: rider.handle, sessionDigest };
}

export async function verifyAstraPassword(env, token, password, ip) {
  await limit(env, "astra:auth:net:" + await digest("net", ip), 36, 15 * 60e3);
  const rider = await verifyAstraSession(env, token);
  await limitHandle(env, rider.handle);
  const row = await env.DB.prepare("SELECT salt,password FROM fx_astra_riders WHERE id=?").bind(rider.id).first();
  if (!row) throw denied();
  if (!validPassword(password) || !safeEqual(await passwordHash(password, row.salt), row.password))
    throw new HttpError(400, "Check your current Astra password.");
  return { ...rider, salt: row.salt };
}

export async function changeAstraPassword(env, value, ip) {
  exactFields(value, ["action", "token", "password", "newPassword"]);
  if (!validPassword(value.newPassword) || value.password === value.newPassword)
    throw new HttpError(400, "Choose a different password of 12–128 characters.");
  const rider = await verifyAstraPassword(env, value.token, value.password, ip);
  const D = await licenceDB(env), salt = randomHex(), hash = await passwordHash(value.newPassword, salt);
  const [updated] = await D.batch([
    D.prepare(`UPDATE fx_astra_riders SET salt=?,password=? WHERE id=? AND salt=?
      AND EXISTS(SELECT 1 FROM fx_astra_sessions WHERE digest=? AND rider=fx_astra_riders.id AND expires_at>?)
      AND EXISTS(SELECT 1 FROM fx_astra_licences WHERE id=fx_astra_riders.licence AND revoked_at IS NULL)`)
      .bind(salt, hash, rider.id, rider.salt, rider.sessionDigest, Date.now()),
    D.prepare(`DELETE FROM fx_astra_sessions WHERE rider=? AND digest<>? AND changes()=1`)
      .bind(rider.id, rider.sessionDigest),
    D.prepare(`UPDATE fx_astra_clients SET refresh_hash=NULL,trusted_until=NULL,allow_trust=0
      WHERE access_digest=? AND EXISTS(SELECT 1 FROM fx_astra_riders WHERE id=? AND salt=?)`)
      .bind(rider.sessionDigest, rider.id, salt),
  ]);
  if (!updated.meta.changes) throw denied();
  return { ok: true };
}

async function authenticate(env, value, request) {
  const { handle, password, action } = value, signup = action === "signup", reset = action === "recover";
  exactFields(value, ["action", "handle", "password", ...(signup ? ["key"] : reset ? ["recoveryCode"] : [])]);
  if (typeof handle !== "string" || !/^[a-z0-9_]{3,24}$/.test(handle) || !validPassword(password))
    throw signup ? new HttpError(400, "Use a 3–24 character Astra handle and a 12–128 character password.")
      : reset ? badRecovery() : badCredentials();
  await limitHandle(env, handle);
  const D = await licenceDB(env);
  const commands = [cleanup(D)];
  let replacement, proof;
  if (signup || reset) {
    const code = reset ? await codeHash(value.recoveryCode, true) : await codeHash(value.key);
    const salt = randomHex(), hash = await passwordHash(password, salt);
    replacement = await newRecovery();
    if (signup) {
      // A duplicate handle cannot spend the key, even under simultaneous signups.
      commands.push(
        D.prepare(`INSERT INTO fx_astra_riders(id,handle,licence,salt,password,created_at)
          SELECT ?,?,id,?,?,? FROM fx_astra_licences
          WHERE digest=? AND claimed_at IS NULL AND revoked_at IS NULL
          ON CONFLICT(handle) DO NOTHING`)
          .bind("astra-" + randomHex(), handle, salt, hash, Date.now(), code),
        D.prepare("UPDATE fx_astra_licences SET digest=NULL,claimed_at=? WHERE digest=? AND changes()=1")
          .bind(Date.now(), code),
      );
    } else {
      commands.push(D.prepare(`UPDATE fx_astra_riders SET salt=?, password=?
        WHERE handle=? AND id=(SELECT rider FROM fx_astra_recovery WHERE digest=?)
        AND EXISTS(SELECT 1 FROM fx_astra_licences WHERE id=fx_astra_riders.licence AND revoked_at IS NULL)`)
        .bind(salt, hash, handle, code));
    }
    // The preceding claim or password change must succeed in this same batch.
    // Only the winner can replace the code and start a session.
    commands.push(D.prepare(`INSERT INTO fx_astra_recovery(rider,digest)
      SELECT id,? FROM fx_astra_riders WHERE handle=? AND changes()=1
      ON CONFLICT(rider) DO UPDATE SET digest=excluded.digest`).bind(replacement.hash, handle));
  } else {
    const rider = await D.prepare(`SELECT r.salt,r.password FROM fx_astra_riders r
      JOIN fx_astra_licences l ON l.id=r.licence WHERE r.handle=? AND l.revoked_at IS NULL`).bind(handle).first();
    // Run the same derivation for an unknown or revoked handle.
    proof = await passwordHash(password, rider?.salt ?? randomHex());
    if (!safeEqual(proof, rider?.password ?? "0".repeat(64)) || !rider) throw badCredentials();
  }
  const token = randomHex(32), session = await hashAstraSession(token);
  // A sign-in with a password checked just before a reset must not slip through.
  const insert = commands.length;
  commands.push(D.prepare(`INSERT INTO fx_astra_sessions(digest,rider,expires_at)
    SELECT ?,r.id,? FROM fx_astra_riders r JOIN fx_astra_licences l ON l.id=r.licence
    WHERE r.handle=? AND l.revoked_at IS NULL AND ${replacement ? "changes()=1" : "r.password=?"}
    RETURNING rider`).bind(session, Date.now() + day, handle, ...(replacement ? [] : [proof])));
  if (reset) commands.push(D.prepare(`DELETE FROM fx_astra_sessions WHERE changes()=1 AND digest<>?
    AND rider=(SELECT rider FROM fx_astra_sessions WHERE digest=?)`).bind(session, session));
  commands.push(registerDevice(D, session, request));
  const results = await D.batch(commands);
  const id = results[insert].results[0]?.rider;
  if (!id) throw signup ? badSignup() : reset ? badRecovery() : badCredentials();
  return { id, handle, token, ...(replacement && { recoveryCode: replacement.recoveryCode }) };
}

export async function astraAccount(env, value, ip, request) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "Check the Astra request.");
  const { action, token } = value;
  if (["signup", "signin", "recover", "renew", "check"].includes(action)) {
    await limit(env, "astra:auth:net:" + await digest("net", ip), 36, 15 * 60e3);
    if (action === "check") return checkKey(env, value);
    if (action === "renew") return renew(env, value);
    return authenticate(env, value, request);
  }
  if (!["me", "logout", "setup"].includes(action)) throw new HttpError(400, "Choose an Astra action.");
  exactFields(value, action !== "setup" ? ["action", "token"]
    : Object.hasOwn(value, "value") ? ["action", "token", "owner", "value"] : ["action", "token", "owner"]);
  await pace(env, "astra:session:" + await digest("net", ip), 3600, 3600e3);
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw denied();
  if (action === "logout") {
    const D = await licenceDB(env), hash = await hashAstraSession(token);
    await D.prepare(`DELETE FROM fx_astra_sessions WHERE digest=? OR digest IN
      (SELECT access_digest FROM fx_astra_clients WHERE id=(SELECT id FROM fx_astra_clients WHERE access_digest=?))`).bind(hash, hash).run();
    return { ok: true };
  }
  const rider = await verifyAstraSession(env, token);
  if (action === "setup") {
    if (value.owner !== rider.id) throw denied();
    return { id: rider.id, sessionDigest: rider.sessionDigest };
  }
  return { id: rider.id, handle: rider.handle };
}
