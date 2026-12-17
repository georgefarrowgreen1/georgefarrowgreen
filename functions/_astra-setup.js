// Private garage state, separate from profile measurements and live rider data.
import { validSetup } from "../fitness/astra-identity.js";
import { tablesOnce } from "./_fitness.js";
import { HttpError } from "./_http.js";

async function make(D) {
  await D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_setup (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision > 0),
    setup TEXT
  )`).run();
}
const ready = env => tablesOnce(env, "astra_setup", make);

export async function astraSetup(env, owner) {
  const D = await ready(env);
  const row = await D.prepare(`SELECT a.revision, a.setup FROM pg_users u
    LEFT JOIN fx_astra_setup a ON a.user_id=u.id WHERE u.id=? AND u.delete_at IS NULL`).bind(owner).first();
  if (!row) throw new HttpError(401, "Your account changed. Reopen Fitness.");
  return decodeGarage(row);
}

// Both account types share the same private wire format, but never the same
// owner lookup, session or storage table.
export function decodeGarage(row) {
  let setup;
  try { setup = row.setup === null ? null : JSON.parse(row.setup); }
  catch { throw new HttpError(503, "Your Astra setup is unavailable."); }
  if (!validSetup(setup)) throw new HttpError(503, "Your Astra setup is unavailable.");
  return { revision: row.revision ?? 0, setup };
}

export function checkGarageUpdate(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).length !== 2
      || !Object.hasOwn(value, "setup") || !Object.hasOwn(value, "revision") || !Number.isSafeInteger(value.revision)
      || value.revision < 0 || value.revision >= Number.MAX_SAFE_INTEGER || !validSetup(value.setup)) {
    throw new HttpError(400, "Check your Astra setup and try again.");
  }
}

export async function saveAstraSetup(env, owner, value) {
  checkGarageUpdate(value);
  const { revision, setup } = value;
  const D = await ready(env), data = setup === null ? null : JSON.stringify(setup);
  // One conditional write per save. A clear retains the revision so a stale
  // initial save or an older offline device cannot resurrect the cleared kit.
  const change = revision === 0
    ? D.prepare(`INSERT INTO fx_astra_setup(user_id, revision, setup)
        SELECT id, 1, ? FROM pg_users WHERE id=? AND delete_at IS NULL
        ON CONFLICT(user_id) DO NOTHING`).bind(data, owner)
    : D.prepare(`UPDATE fx_astra_setup SET setup=?, revision=revision+1
        WHERE user_id=? AND revision=?
        AND EXISTS(SELECT 1 FROM pg_users WHERE id=fx_astra_setup.user_id AND delete_at IS NULL)`).bind(data, owner, revision);
  if ((await change.run()).meta.changes === 1) return { revision: revision + 1, setup };
  return { error: "Your setup changed on another device.", ...await astraSetup(env, owner) };
}
