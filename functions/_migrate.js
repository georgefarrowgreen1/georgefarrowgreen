// @ts-check
// The database's schema is migrations/ (.sql files, numbered, reviewed, never changed once applied). The deploy applies
// any production hasn't had with `wrangler d1 migrations apply` before the new code goes out; where its token can't reach
// D1, the new code applies them itself, here, before its first request: the same files (bundled when the Worker's built:
// functions/_migrations.js), each in one batch (D1 runs a batch as a transaction) with its name recorded in the same
// d1_migrations table Wrangler keeps, so whichever applies one, the other sees it done.
// Once per copy of the server: a look at KV (the newest migration it saw applied), or else at d1_migrations; nothing more
// unless one's missing. Two copies applying the same one at once: the second's batch fails (its name is already there)
// and is rolled back, which is a migration done.
import { MIGRATIONS } from "./_migrations.js";

const KV_KEY = "site:migrated";
const TABLE = `CREATE TABLE IF NOT EXISTS "d1_migrations"(
		id         INTEGER PRIMARY KEY AUTOINCREMENT,
		name       TEXT UNIQUE,
		applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
);`;

// (the answer, once a check has finished; never the check itself. A Worker's promise settles only in the request that
// made it, so a check shared with later requests fails all of them when its own request is cancelled, as a phone on a
// weak signal cancels them; each request before the first answer runs its own check, which two copies already survive)
/** @type {WeakMap<object, string[]>} */
const ready = new WeakMap();

/**
 * Every bundled migration applied to env.DB (once per database binding per copy of the server): the names it applied
 * (the same answer to each request after, which doesn't ask again).
 * @param {any} env
 * @param {{ name: string, statements: string[] }[] | null} [list]
 * @returns {Promise<string[]>}
 */
export async function migrated(env, list = MIGRATIONS) {
  if (!list?.length || !env?.DB) return [];
  const known = ready.get(env.DB);
  if (known) return known;
  const applied = await apply(env, list);
  if (!ready.has(env.DB)) ready.set(env.DB, applied);
  return /** @type {string[]} */ (ready.get(env.DB));
}

/**
 * @param {any} env
 * @param {{ name: string, statements: string[] }[]} list
 */
async function apply(env, list) {
  const DB = env.DB, newest = list[list.length - 1].name;
  const seen = await env.BIO_KV?.get(KV_KEY).catch(() => null);
  if (seen && seen >= newest) return [];
  await DB.prepare(TABLE).run();
  const done = new Set(((await DB.prepare(`SELECT name FROM "d1_migrations"`).all()).results || []).map((/** @type {any} */ r) => r.name));
  const applied = [];
  for (const m of list) {
    if (done.has(m.name)) continue;
    try {
      await DB.batch([...m.statements.map((s) => DB.prepare(s)), DB.prepare(`INSERT INTO "d1_migrations" (name) VALUES (?1)`).bind(m.name)]);
      applied.push(m.name);
    } catch (e) {
      // (another copy of the server applied it first: its name's there now; anything else is a migration that fails)
      if (!(await DB.prepare(`SELECT 1 AS done FROM "d1_migrations" WHERE name = ?1`).bind(m.name).first())) throw e;
    }
  }
  // (the newest this copy knows of, unless KV has a newer one: an older version still running, or rolled back to, never
  // marks the database as less migrated than it is)
  if (!seen || seen < newest) await env.BIO_KV?.put(KV_KEY, newest).catch(() => {});
  if (applied.length) console.log(JSON.stringify({ migrations: "applied", names: applied }));
  return applied;
}
