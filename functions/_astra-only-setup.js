// Only for a session authenticated by the standalone Astra account dispatcher.
// Keep this storage isolated even if an InFlite account uses the same ID.
import { licenceDB } from "./_astra-licence.js";
import { checkGarageUpdate, decodeGarage } from "./_astra-setup.js";
import { tablesOnce } from "./_fitness.js";
import { HttpError } from "./_http.js";

async function make(D) {
  await D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_only_setup (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision > 0),
    setup TEXT
  )`).run();
}

// A session could expire, sign out or lose its licence after authentication.
// Recheck access in each read or change, including the read after a conflict.
const active = `fx_astra_riders r JOIN fx_astra_licences l ON l.id=r.licence AND l.revoked_at IS NULL
  JOIN fx_astra_sessions s ON s.rider=r.id AND s.digest=? AND s.expires_at>?`;
async function read(D, owner, digest) {
  const row = await D.prepare(`SELECT a.revision, a.setup FROM ${active}
    LEFT JOIN fx_astra_only_setup a ON a.user_id=r.id WHERE r.id=?`).bind(digest, Date.now(), owner).first();
  if (!row) throw new HttpError(401, "Sign in to Astra again.");
  return decodeGarage(row);
}

export async function standaloneSetup(env, owner, value, digest) {
  if (!digest) throw new HttpError(401, "Sign in to Astra again.");
  if (value !== undefined) checkGarageUpdate(value);
  await licenceDB(env);
  const D = await tablesOnce(env, "astra_only_setup", make);
  if (value === undefined) return read(D, owner, digest);
  const { revision, setup } = value, data = setup === null ? null : JSON.stringify(setup);
  // Keep the revision when clearing so a delayed save cannot undo a deletion.
  const change = revision === 0
    ? D.prepare(`INSERT INTO fx_astra_only_setup(user_id, revision, setup)
        SELECT r.id, 1, ? FROM ${active} WHERE r.id=? ON CONFLICT(user_id) DO NOTHING`).bind(data, digest, Date.now(), owner)
    : D.prepare(`UPDATE fx_astra_only_setup SET setup=?, revision=revision+1
        WHERE user_id=? AND revision=?
        AND EXISTS(SELECT 1 FROM ${active} WHERE r.id=fx_astra_only_setup.user_id)`).bind(data, owner, revision, digest, Date.now());
  if ((await change.run()).meta.changes === 1) return { revision: revision + 1, setup };
  return { error: "Your setup changed on another device.", ...await read(D, owner, digest) };
}
