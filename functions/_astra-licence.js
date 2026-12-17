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

function exactFields(value, fields) {
  if (Object.keys(value).length !== fields.length || !fields.every(k => Object.hasOwn(value, k)))
    throw new HttpError(400, "Check the Astra request.");
}

async function authenticate(env, value, ip) {
  const { handle, password, action } = value, signup = action === "signup";
  await limit(env, "astra:auth:net:" + await digest("net", ip), 36, 15 * 60e3);
  exactFields(value, signup ? ["action", "handle", "password", "key"] : ["action", "handle", "password"]);
  if (typeof handle !== "string" || !/^[a-z0-9_]{3,24}$/.test(handle) ||
      typeof password !== "string" || password.length < 12 || password.length > 128 || /[\ud800-\udfff]/u.test(password))
    throw signup ? new HttpError(400, "Use a 3–24 character Astra handle and a 12–128 character password.") : badCredentials();
  await limit(env, "astra:auth:name:" + await digest("handle", handle), 12, 15 * 60e3);
  const D = await licenceDB(env);
  const commands = [];
  let id;
  if (signup) {
    const { key } = value;
    if (typeof key !== "string" || key.length > 96 || !/^[a-zA-Z0-9 -]+$/.test(key)) throw badSignup();
    const normalized = key.replace(/[ -]/g, "").toUpperCase();
    if (!/^ASTRA[A-F0-9]{32}$/.test(normalized)) throw badSignup();
    id = "astra-" + randomHex();
    const salt = randomHex(), hash = await passwordHash(password, salt);
    // Claim, consume and create the first session in one transaction. A
    // duplicate handle cannot spend the key, even under simultaneous signups.
    commands.push(
      D.prepare(`INSERT INTO fx_astra_riders(id,handle,licence,salt,password,created_at)
        SELECT ?,?,id,?,?,? FROM fx_astra_licences
        WHERE digest=? AND claimed_at IS NULL AND revoked_at IS NULL
        ON CONFLICT(handle) DO NOTHING`)
        .bind(id, handle, salt, hash, Date.now(), await digest("licence", normalized.slice(5))),
      D.prepare(`UPDATE fx_astra_licences SET digest=NULL, claimed_at=?
        WHERE id=(SELECT licence FROM fx_astra_riders WHERE id=?)`).bind(Date.now(), id),
    );
  } else {
    const rider = await D.prepare(`SELECT r.id,r.salt,r.password FROM fx_astra_riders r
      JOIN fx_astra_licences l ON l.id=r.licence WHERE r.handle=? AND l.revoked_at IS NULL`).bind(handle).first();
    // Run the same derivation for an unknown or revoked handle.
    const hash = await passwordHash(password, rider?.salt ?? randomHex());
    if (!safeEqual(hash, rider?.password ?? "0".repeat(64)) || !rider) throw badCredentials();
    id = rider.id;
  }
  const token = randomHex(32), now = Date.now();
  commands.push(
    D.prepare(`DELETE FROM fx_astra_sessions WHERE digest IN
      (SELECT digest FROM fx_astra_sessions WHERE expires_at<=? ORDER BY expires_at LIMIT 100)`).bind(now),
    // Check revocation again inside the transaction after password verification.
    D.prepare(`INSERT INTO fx_astra_sessions(digest,rider,expires_at)
      SELECT ?,r.id,? FROM fx_astra_riders r JOIN fx_astra_licences l ON l.id=r.licence
      WHERE r.id=? AND l.revoked_at IS NULL`).bind(await hashAstraSession(token), now + day, id),
  );
  const results = await D.batch(commands);
  if (!results.at(-1).meta.changes) throw signup ? badSignup() : badCredentials();
  return { id, handle, token };
}

export async function astraAccount(env, value, ip) {
  const { action, token } = value;
  if (action === "signup" || action === "signin") return authenticate(env, value, ip);
  if (!["me", "logout", "setup"].includes(action)) throw new HttpError(400, "Choose an Astra action.");
  exactFields(value, action !== "setup" ? ["action", "token"]
    : Object.hasOwn(value, "value") ? ["action", "token", "owner", "value"] : ["action", "token", "owner"]);
  await pace(env, "astra:session:" + await digest("net", ip), 3600, 3600e3);
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token)) throw denied();
  const D = await licenceDB(env), hash = await hashAstraSession(token);
  if (action === "logout") {
    await D.prepare("DELETE FROM fx_astra_sessions WHERE digest=?").bind(hash).run();
    return { ok: true };
  }
  const rider = await D.prepare(`SELECT r.id,r.handle FROM fx_astra_sessions s
    JOIN fx_astra_riders r ON r.id=s.rider JOIN fx_astra_licences l ON l.id=r.licence
    WHERE s.digest=? AND s.expires_at>? AND l.revoked_at IS NULL`).bind(hash, Date.now()).first();
  if (!rider || (action === "setup" && value.owner !== rider.id)) throw denied();
  if (action === "setup") return { id: rider.id, sessionDigest: hash };
  return { id: rider.id, handle: rider.handle };
}
