// @ts-check
// The way in for InFlite 2 (the inflite repo's gen2/), while the two run side by side on the same accounts. Its
// identity service asks here, server to server, for the few things about an account that no other route gives; what it
// reads and changes of the account's own things it does through the routes everyone uses, with a sign-in made here.
//   POST /api/account/gen2/adopt    the browser's cookie (passed on once): whose it is, its passkeys' public halves and,
//                                   asked for (vaults), Chat's key as it's locked, for the phone to open and carry over.
//                                   Or, by one of its passkeys instead: the same, less any key (InFlite 2 checks the
//                                   passkey was used before it believes it)
//   POST /api/account/gen2/session  a sign-in of InFlite 2's own for an account, or word of the one it has (had): the same
//                                   one, a new one in its place before it's too old, or ended (from here, by its owner)
//   POST /api/account/gen2/create   an account for someone who joined there: no password, no email, nothing to sign in
//                                   with here. Asked again with the same id and key, the same account
//   POST /api/account/gen2/rename   their new name
//   POST /api/account/gen2/alive    which of these accounts are still here
//   POST /api/account/gen2/end      InFlite 2's sign-in ended; all: every sign-in, as "This wasn't me" does
//   POST /api/account/gen2/remove   an account made by create, gone. Never one made here: its owner deletes that here
// All of it needs GEN2_KEY, a secret the two share (at least 32 characters). Not set, none of this is here (404).
// (made: an account from create has an address no mail can go to, under MADE, which it keeps for good: with no sign-in
// here there's no way to give it another)

import { HttpError, db, hex, sha256, safeEqual, randomToken, b64url, cleanPub, handleTaken, HANDLE_RE, UUID_RE, SWIFT_MAX, SESSION_TTL, SESSION_MAX, DAY } from "./_pigeon.js";
import { cookieUser } from "./_account.js";
import { json, body } from "./_accountapi.js";
import { routes } from "./_routes.js";
import { v } from "./_validate.js";
import { cleanName } from "./_profile.js";
import { proofHash, lockVault, openVault } from "./_atrest.js";
import { logEvent } from "./_activity.js";
import { removeAccount } from "./_accounts.js";

/** @typedef {import("./_account.js").D1Database} D1Database */
/** @typedef {import("./_account.js").Row} Row */
/** @typedef {import("./_account.js").Env & { GEN2_KEY?: string }} Env */

const MADE = "@gen2.invalid", LABEL = "InFlite 2", RENEW = 30 * DAY;
const made = /** @param {Row} u */ (u) => String(u.email).endsWith(MADE);
const primary = /** @param {Env} env @returns {Promise<D1Database>} */ async (env) => { const D = /** @type {any} */ (await db(env)); return D.withSession ? D.withSession("first-primary") : D; };

// (in constant time, before anything else is read. A key too short to be one is as good as none)
/** @param {{ request: Request, env: Env }} ctx */
async function gen2Keyed({ request, env }) {
  const mine = typeof env?.GEN2_KEY === "string" ? env.GEN2_KEY : "";
  if (mine.length < 32) throw new HttpError(404, "Not found.");
  const [a, b] = await Promise.all([sha256(request.headers.get("X-Gen2-Key") || ""), sha256(mine)]);
  if (!safeEqual(hex(a), hex(b))) throw new HttpError(401, "Not allowed.");
}

// Names there can be longer than here, and have in them what names here can't (functions/_profile.js cleanName)
const nameHere = /** @param {unknown} n */ (n) => cleanName(String(n || "").replace(/www\./gi, "").replace(/[@/\\:<>]/g, " ").replace(/\.(?=\S)/g, ". ").replace(/^[\s.]+$/, "") || "Someone", "Someone");
// (a handle near their name, then with a number after it: "Zoë B-W" → zoe_b_w, zoe_b_w_4821)
/** @param {string} name @param {number} go */
function handleFor(name, go) {
  let h = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 15).replace(/_+$/, "");
  if (h.length < 3) h = "member";
  return go ? `${h}_${1000 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9000)}` : h;
}

/** @param {D1Database} D @param {string} id @returns {Promise<Row>} */
async function userOf(D, id) {
  const u = await D.prepare("SELECT * FROM pg_users WHERE id = ?").bind(id).first();
  if (!u) throw new HttpError(404, "That account isn’t here any more.", "account");
  return u;
}
const passkeysOf = /** @param {D1Database} D @param {string} id */ async (D, id) => (await D.prepare("SELECT id, public_key, alg, sign_count, rp, label, created_at, vault FROM pg_passkeys WHERE user_id = ? ORDER BY created_at").bind(id).all()).results;

const ID = v.string({ pattern: UUID_RE });
// (accounts from before ids were UUIDs, should there be any, are still theirs)
const ANY = v.string({ min: 1, max: 64 }), TOKEN = v.string({ pattern: /^[A-Za-z0-9_-]{20,100}$/ });
const route = routes({ server: gen2Keyed, read: body });

export const GEN2_ROUTES = {
  // (handed: a sign-in an app gave a browser that was signed in to nothing, good for the account's page alone)
  "POST gen2/adopt": route({ access: "server", body: { limit: 2048, schema: v.object({ vaults: v.optional(v.boolean()), passkey: v.optional(v.string({ pattern: /^[A-Za-z0-9_-]{1,1364}$/ })) }) } }, async ({ request, env, body: b }) => {
    const D = await primary(env);
    // (deleting: signed out everywhere, as it is here)
    const u = /** @type {any} */ (b.passkey ? await D.prepare("SELECT * FROM pg_users WHERE id = (SELECT user_id FROM pg_passkeys WHERE id = ?) AND delete_at IS NULL").bind(b.passkey).first() : await cookieUser(request, env));
    if (!u || u.handed) return json({ signedIn: false });
    if (b.passkey) b.vaults = false;
    const pks = await passkeysOf(D, u.id), open = /** @param {string | null} x */ (x) => (b.vaults && x ? openVault(env, u.id, x) : null);
    return json({
      signedIn: true, id: u.id, name: u.name, handle: u.handle, email: u.email_ok > 0 ? u.email : null, authAt: u.authAt || 0, pub: JSON.parse(u.pub), made: made(u), password: u.pw_at != null,
      salt: b.vaults ? u.salt : null, vault: await open(u.vault),
      passkeys: await Promise.all(pks.map(async (p) => ({ id: p.id, publicKey: p.public_key, alg: p.alg, count: p.sign_count || 0, rp: p.rp || "georgefarrowgreen.com", label: p.label || null, createdAt: p.created_at, vault: await open(p.vault) }))),
    });
  }),

  // (proved: they've just shown it's them there, with a passkey, so the sign-in here is as fresh. passkeys: the ones
  // still on the account, so one taken off here stops working there)
  "POST gen2/session": route({ access: "server", body: { limit: 1024, schema: v.object({ id: ANY, had: v.optional(TOKEN), proved: v.optional(v.boolean()) }) } }, async ({ env, body: b }) => {
    const D = await primary(env), u = await userOf(D, b.id), t = Date.now(), passkeys = (await passkeysOf(D, u.id)).map((p) => p.id);
    if (u.delete_at) throw new HttpError(403, "This account is being deleted.", "deleting");
    let had = null;
    if (b.had) {
      had = hex(await sha256(b.had));
      const s = await D.prepare("SELECT created_at, seen_at FROM pg_sessions WHERE hash = ? AND user_id = ? AND seen_at >= ? AND created_at >= ?").bind(had, u.id, t - SESSION_TTL, t - SESSION_MAX).first();
      if (!s) return json({ ended: true, passkeys });
      if (s.created_at > t - SESSION_MAX + RENEW) {
        await D.prepare("UPDATE pg_sessions SET seen_at = ?1, auth_at = CASE WHEN ?2 THEN ?1 ELSE auth_at END WHERE hash = ?3").bind(t, Number(!!b.proved), had).run();
        return json({ same: true, passkeys });
      }
    }
    const bearer = randomToken(32), cookie = randomToken(32), hash = hex(await sha256(bearer));
    await D.batch([
      // (one at a time: whatever it had before goes)
      D.prepare("DELETE FROM pg_sessions WHERE user_id = ? AND label = ?").bind(u.id, LABEL),
      D.prepare("INSERT INTO pg_sessions (hash, user_id, created_at, seen_at, auth_at, label, site_hash) VALUES (?, ?, ?, ?, ?, ?, ?)").bind(hash, u.id, t, t, b.proved ? t : 0, LABEL, hex(await sha256(cookie))),
    ]);
    if (!had) await logEvent(env, u.id, "signin", /** @type {any} */ (null), /** @type {any} */ (LABEL));
    return json({ cookie, bearer, passkeys });
  }),

  "POST gen2/create": route({ access: "server", body: { limit: 2048, schema: v.object({ id: ID, name: v.string({ max: 200 }), pub: v.object({ kty: v.string(), crv: v.string(), x: v.string({ max: 64 }), y: v.string({ max: 64 }) }) }) } }, async ({ env, body: b }) => {
    const D = await primary(env), pub = await cleanPub(b.pub), name = nameHere(b.name), t = Date.now();
    const before = async () => {
      const u = await D.prepare("SELECT id, handle, email, pub FROM pg_users WHERE id = ?").bind(b.id).first();
      if (u && (!made(u) || u.pub !== pub)) throw new HttpError(409, "That account already exists.", "account");
      return u && json({ id: u.id, handle: u.handle });
    };
    // (a proof nobody has, so no password can match it; and nothing locked, as its key's kept locked there)
    const proof = await proofHash(env, randomToken(32)), salt = "a2:" + b64url(crypto.getRandomValues(new Uint8Array(16))), vault = await lockVault(env, b.id, "");
    for (let go = 0; go < 8; go++) {
      const already = await before(); if (already) return already;
      const handle = handleFor(name, go);
      if (!HANDLE_RE.test(handle) || await handleTaken(D, handle)) continue;
      const r = /** @type {any} */ (await D.prepare(`INSERT INTO pg_users (id, handle, name, email, pub, salt, proof_hash, vault, swift, swift_at, created_at, seen_at, notify_prefs, pigeons, new_way, noted_at)
        VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10, ?10, ?11, 0, 'instant', ?10) ON CONFLICT DO NOTHING`)
        .bind(b.id, handle, name, b.id + MADE, pub, salt, proof, vault, SWIFT_MAX, t, JSON.stringify({ names: false })).run());
      if (!r.meta.changes) continue;      // (the handle, or the id, taken a moment ago)
      await logEvent(env, b.id, "signup", /** @type {any} */ (null), /** @type {any} */ (LABEL));
      return json({ id: b.id, handle }, 201);
    }
    throw new HttpError(503, "Busy. Try again in a moment.");
  }),

  "POST gen2/rename": route({ access: "server", body: { limit: 1024, schema: v.object({ id: ANY, name: v.string({ min: 1, max: 200 }) }) } }, async ({ env, body: b }) => {
    const D = await primary(env), u = await userOf(D, b.id), name = nameHere(b.name);
    if (u.delete_at) throw new HttpError(403, "This account is being deleted.", "deleting");
    await D.prepare("UPDATE pg_users SET name = ? WHERE id = ?").bind(name, u.id).run();
    return json({ ok: true, name });
  }),

  // (gone is said outright, never left to be worked out from who's missing. An account made by create is InFlite 2's to
  // keep: being asked after counts as being used, so a year of quiet here doesn't take it: functions/_retention.js)
  "POST gen2/alive": route({ access: "server", body: { limit: 32 * 1024, schema: v.object({ ids: v.array(ANY, { max: 200 }) }) } }, async ({ env, body: b }) => {
    const D = await primary(env), ids = [...new Set(b.ids)], t = Date.now(), list = JSON.stringify(ids);
    const { results } = await D.prepare("SELECT id, delete_at FROM pg_users WHERE id IN (SELECT value FROM json_each(?))").bind(list).all();
    await D.prepare("UPDATE pg_users SET seen_at = ?1 WHERE id IN (SELECT value FROM json_each(?2)) AND substr(email, -length(?3)) = ?3 AND COALESCE(seen_at, 0) < ?4").bind(t, list, MADE, t - 7 * DAY).run();
    const here = new Map(results.map((r) => [r.id, r.delete_at ? "deleting" : "alive"]));
    const of = /** @param {string | undefined} how */ (how) => ids.filter((id) => here.get(id) === how);
    return json({ alive: of("alive"), deleting: of("deleting"), gone: of(undefined) });
  }),

  // (all: as an email's "This wasn't me" has it (functions/api/account recoverAccount), but for the passkeys, which are
  // looked over there)
  "POST gen2/end": route({ access: "server", body: { limit: 256, schema: v.object({ id: ANY, all: v.optional(v.boolean()) }) } }, async ({ env, body: b }) => {
    const D = await primary(env);
    if (!b.all) { await D.prepare("DELETE FROM pg_sessions WHERE user_id = ? AND label = ?").bind(b.id, LABEL).run(); return json({ ok: true }); }
    await D.batch([
      D.prepare("DELETE FROM pg_sessions WHERE user_id = ?").bind(b.id),
      D.prepare("DELETE FROM pg_resets WHERE user_id = ? AND used_at IS NULL").bind(b.id),
      D.prepare("UPDATE pg_users SET email_new = NULL, email_new_code = NULL, email_new_at = NULL WHERE id = ?").bind(b.id),
    ]);
    await logEvent(env, b.id, "secured", /** @type {any} */ (null), /** @type {any} */ (LABEL));
    return json({ ok: true });
  }),

  "POST gen2/remove": route({ access: "server", body: { limit: 256, schema: v.object({ id: ID }) } }, async ({ env, body: b }) => {
    const u = await (await primary(env)).prepare("SELECT id, email FROM pg_users WHERE id = ?").bind(b.id).first();
    if (!u || !made(u)) return json({ removed: false });
    await removeAccount(env, b.id);
    return json({ removed: true });
  }),
};
