// Astra-only WebAuthn. A discoverable credential belongs to the riding host
// alone. InFlite's passkeys, cookie and related-site trust never enter here.
import { b64url, fromB64url, checkClientData, checkRegistration, verifyAssertionProof,
  newChallenge, sha256, hex, HttpError, limit } from "./_pigeon.js";
import { tablesOnce } from "./_fitness.js";
import { licenceDB, startAstraSession, verifyAstraSession, verifyAstraPassword } from "./_astra-licence.js";

const rp = "astra.inflite.ai", origin = "https://" + rp;
const sites = { PASSKEY_SITE: rp, PASSKEY_APPS_SITE: rp };
const create = "astra-only:create", login = "astra-only:get", maxKeys = 8;
const invalid = () => new HttpError(400, "Check the Astra passkey request.");
const refused = () => new HttpError(401, "This passkey couldn’t sign in to Astra.");
const sessionEnded = () => new HttpError(401, "Sign in to Astra again.", "session");
const full = () => new HttpError(409, "Remove a passkey before adding another.");
const userHandle = id => b64url(new TextEncoder().encode(id));
const binding = async a => hex(await sha256("astra:registration:" + a.sessionDigest + ":" + a.salt));

async function make(D) {
  // Database triggers also cover password recovery, admin revocation and
  // concurrent changes made by other clients without relying on their UI.
  await D.batch([
    D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_passkeys (
      id TEXT PRIMARY KEY NOT NULL, rider TEXT NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
      credential TEXT UNIQUE NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL,
      sign_count INTEGER NOT NULL, created_at INTEGER NOT NULL, used_at INTEGER
    )`),
    D.prepare("CREATE INDEX IF NOT EXISTS fx_astra_passkey_owner ON fx_astra_passkeys(rider)"),
    D.prepare(`CREATE TRIGGER IF NOT EXISTS fx_astra_reset_keys AFTER UPDATE OF password,salt ON fx_astra_riders
      BEGIN DELETE FROM fx_astra_passkeys WHERE rider=NEW.id; END`),
    D.prepare(`CREATE TRIGGER IF NOT EXISTS fx_astra_revoke_keys AFTER UPDATE OF revoked_at ON fx_astra_licences
      WHEN NEW.revoked_at IS NOT NULL
      BEGIN DELETE FROM fx_astra_passkeys WHERE rider=(SELECT id FROM fx_astra_riders WHERE licence=NEW.id); END`),
  ]);
}

const live = `SELECT r.salt FROM fx_astra_riders r JOIN fx_astra_sessions s ON r.id=s.rider
  JOIN fx_astra_licences l ON l.id=r.licence
  WHERE r.id=? AND s.digest=? AND s.expires_at>? AND l.revoked_at IS NULL`;
const guard = a => [a.id, a.sessionDigest, Date.now()];
// Read the active session and its keys together. An empty list still returns
// one owner row, so a logout during the password check fails closed.
async function ownedKeys(D, a, registering) {
  const { results } = await D.prepare(`WITH owner AS (${live})
    SELECT ${registering ? "k.credential" : "k.id,k.created_at AS createdAt"}
    FROM owner LEFT JOIN fx_astra_passkeys k ON k.rider=?
    ${registering ? "WHERE owner.salt=?" : ""} ORDER BY k.created_at DESC,k.id DESC`)
    .bind(...guard(a), a.id, ...(registering ? [a.salt] : [])).all();
  if (!results.length) throw sessionEnded();
  return results.filter(k => registering ? k.credential : k.id);
}
function fields(b, ...names) {
  if (Object.keys(b).length !== names.length + 1 || !names.every(k => Object.hasOwn(b, k))) throw invalid();
}
function encoded(value, max) {
  return typeof value === "string" && value.length <= max && /^[A-Za-z0-9_-]+$/.test(value)
    && b64url(fromB64url(value)) === value;
}

async function check(env, request, b, mode, owner) {
  if (!encoded(b.id, 1364) || !encoded(b.clientDataJSON, 4096) || !encoded(b.authenticatorData, 8192)
    || !encoded(b.challenge, 43) || b.challenge.length !== 43) throw invalid();
  // checkClientData also supports the InFlite hub. Limit its input to a
  // top-level response from Astra before consuming the scoped challenge.
  let client;
  try { client = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(fromB64url(b.clientDataJSON))); }
  catch { throw invalid(); }
  if (client?.origin !== origin || client.topOrigin !== undefined) throw invalid();
  await checkClientData(env, request, b, mode === create ? "webauthn.create" : "webauthn.get", mode, owner);
}

async function signIn(D, env, request, b) {
  fields(b, "challenge", "id", "clientDataJSON", "authenticatorData", "userHandle", "signature");
  if (!encoded(b.userHandle, 86) || !encoded(b.signature, 1024)) throw invalid();
  await check(env, request, b, login);
  const key = await D.prepare("SELECT id,rider,public_key,alg,sign_count FROM fx_astra_passkeys WHERE credential=?")
    .bind(b.id).first();
  if (!key || b.userHandle !== userHandle(key.rider)) throw refused();
  const proof = await verifyAssertionProof({ ...key, rp }, request, b, sites).catch(() => null);
  if (!proof) throw refused();
  // The guard executes inside the session batch. Recheck ownership and count
  // there, including zero counters on synced passkeys and concurrent removal.
  const claim = D.prepare(`UPDATE fx_astra_passkeys SET sign_count=?, used_at=?
    WHERE id=? AND rider=? AND public_key=? AND (sign_count<? OR (sign_count=0 AND ?=0))`)
    .bind(proof.count, Date.now(), key.id, key.rider, key.public_key, proof.count, proof.count);
  return startAstraSession(env, key.rider, claim, undefined, request);
}

async function register(D, env, request, b) {
  fields(b, "token", "challenge", "id", "clientDataJSON", "authenticatorData", "alg", "publicKey");
  if (![-7, -257].includes(b.alg) || !encoded(b.publicKey, 2048)) throw invalid();
  const a = await verifyAstraSession(env, b.token);
  const current = await D.prepare(live).bind(...guard(a)).first();
  if (!current) throw sessionEnded();
  await check(env, request, b, create, await binding({ ...a, salt: current.salt }));
  const count = await checkRegistration(request, sites, b);
  const added = await D.prepare(`INSERT INTO fx_astra_passkeys(id,rider,credential,public_key,alg,sign_count,created_at)
    SELECT ?,?,?,?,?,?,? WHERE (${live})=?
      AND (SELECT COUNT(*) FROM fx_astra_passkeys WHERE rider=?)<?
    ON CONFLICT(credential) DO NOTHING`)
    .bind(hex(crypto.getRandomValues(new Uint8Array(8))), a.id, b.id, b.publicKey, b.alg, count, Date.now(),
      ...guard(a), current.salt, a.id, maxKeys).run();
  if (!added.meta.changes) throw new HttpError(409, "Couldn’t add that passkey. Check your account and try again.");
  return { ok: true };
}

export async function astraPasskey(env, b, ip, request) {
  if (request.method !== "POST" || new URL(request.url).origin !== origin || request.headers.get("Origin") !== origin
      || (request.headers.has("Sec-Fetch-Site") && request.headers.get("Sec-Fetch-Site") !== "same-origin"))
    throw new HttpError(403, "Open Astra on the web to use a passkey.");
  await limit(env, "astra:passkey:" + hex(await sha256("network:" + ip)), 120, 15 * 60e3);
  if (b.action === "passkey-options") {
    fields(b);
    return { challenge: await newChallenge(env, login) };
  }
  await licenceDB(env);
  const D = await tablesOnce(env, "astra_passkeys", make);
  if (b.action === "passkey-signin") return signIn(D, env, request, b);
  if (b.action === "passkey-add") return register(D, env, request, b);
  if (b.action === "passkey-list") {
    fields(b, "token");
    const a = await verifyAstraSession(env, b.token);
    return { passkeys: await ownedKeys(D, a, false) };
  }
  if (b.action === "passkey-add-options") {
    fields(b, "token", "password");
    const a = await verifyAstraPassword(env, b.token, b.password, ip);
    const results = await ownedKeys(D, a, true);
    if (results.length >= maxKeys) throw full();
    return { challenge: await newChallenge(env, create, await binding(a)), userId: userHandle(a.id),
      handle: a.handle, exclude: results.map(row => row.credential) };
  }
  if (b.action === "passkey-remove") {
    fields(b, "token", "password", "id");
    if (typeof b.id !== "string" || !/^[a-f0-9]{16}$/.test(b.id)) throw invalid();
    const a = await verifyAstraPassword(env, b.token, b.password, ip);
    const [removed] = await D.batch([
      D.prepare(`DELETE FROM fx_astra_passkeys WHERE id=? AND rider=? AND (${live})=?`)
        .bind(b.id, a.id, ...guard(a), a.salt),
      // A restored tab gets a fresh session. Its rotating trust credential
      // still belongs to the original session in this same device group.
      D.prepare(`DELETE FROM fx_astra_sessions WHERE rider=? AND changes()=1
        AND digest IN (SELECT c.access_digest FROM fx_astra_clients c
          WHERE c.id<>(SELECT id FROM fx_astra_clients WHERE access_digest=?))`).bind(a.id, a.sessionDigest),
    ]);
    if (!removed.meta.changes) throw new HttpError(409, "Check your passkeys and try again.");
    return { ok: true };
  }
  throw invalid();
}
