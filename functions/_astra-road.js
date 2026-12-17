// A private, explicitly backed up road. A garage save must never add, replace
// or clear this data. No file, activity id, timestamps, title or GPS origin.
import { tablesOnce } from "./_fitness.js";
import { licenceDB } from "./_astra-licence.js";
import { HttpError, readCapped } from "./_pigeon.js";

export const maxRoadBytes = 4 * 1024 * 1024;
const invalid = () => new HttpError(400, "Choose a valid projected Astra road.");

async function make(D) {
  await D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_road (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES pg_users(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision>0), road BLOB
  )`).run();
}
async function makeOnly(D) {
  await D.prepare(`CREATE TABLE IF NOT EXISTS fx_astra_only_road (
    user_id TEXT PRIMARY KEY NOT NULL REFERENCES fx_astra_riders(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL CHECK(revision>0), road BLOB
  )`).run();
}

function valid(road) {
  if (!road || !Array.isArray(road.line) || typeof road.flat !== "boolean" ||
      Object.keys(road).some(k => !["line", "flat", "surface"].includes(k)) ||
      (Object.hasOwn(road, "surface") && !["Gravel", "Asphalt"].includes(road.surface))) return false;
  const points = road.line;
  if (points.length < 2 || points.length > 100102 || points[0]?.[0] !== 0 || points[0]?.[2] !== 0) return false;
  // x and z are offsets in metres from the start. y is elevation. Preserve
  // the original precision so importing the backup yields the same course id.
  return points.every(p => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)
    && Math.abs(p[0]) <= 501000 && Math.abs(p[2]) <= 501000 && p[1] >= -500 && p[1] <= 10000);
}

async function encode(road) {
  if (road === null) return null;
  if (!valid(road)) throw invalid();
  const raw = new Blob([JSON.stringify(road)]);
  if (raw.size > maxRoadBytes - 256) throw new HttpError(413, "Choose a shorter road.");
  const packed = await new Response(raw.stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer();
  // Leave headroom under D1's 2 MiB row limit.
  if (packed.byteLength > 1900000) throw new HttpError(413, "Choose a shorter road.");
  return new Uint8Array(packed);
}

async function decode(blob) {
  if (blob === null) return null;
  try {
    const stream = new Blob([new Uint8Array(blob)]).stream().pipeThrough(new DecompressionStream("gzip"));
    const bytes = await readCapped(new Response(stream), maxRoadBytes);
    const road = JSON.parse(new TextDecoder().decode(bytes));
    if (valid(road)) return road;
  } catch { /* Never disclose a malformed or oversized stored payload. */ }
  throw new HttpError(503, "Your Astra road is unavailable.");
}

export async function astraRoad(env, owner, value, sessionDigest) {
  const standalone = sessionDigest !== undefined;
  if (standalone) await licenceDB(env);
  const D = standalone ? await tablesOnce(env, "astra_only_road", makeOnly) : await tablesOnce(env, "astra_road", make);
  const table = standalone ? "fx_astra_only_road" : "fx_astra_road";
  const live = standalone ? `SELECT r.id FROM fx_astra_riders r
    JOIN fx_astra_sessions s ON s.rider=r.id JOIN fx_astra_licences l ON l.id=r.licence
    WHERE r.id=? AND s.digest=? AND s.expires_at>? AND l.revoked_at IS NULL`
    : "SELECT id FROM pg_users WHERE id=? AND delete_at IS NULL";
  const args = () => standalone ? [owner, sessionDigest, Date.now()] : [owner];
  if (value !== undefined) {
    if (!value || typeof value !== "object" || Object.keys(value).length !== 2 || !Object.hasOwn(value, "road") ||
        !Number.isSafeInteger(value.revision) || value.revision < 0 || value.revision >= Number.MAX_SAFE_INTEGER) throw invalid();
    const packed = await encode(value.road);
    // Check the session at commit, after compression. Clearing retains the
    // revision so a delayed save cannot resurrect a deleted road.
    const change = value.revision === 0
      ? D.prepare(`INSERT INTO ${table}(user_id,revision,road) SELECT id,1,? FROM (${live})
          WHERE 1 ON CONFLICT(user_id) DO NOTHING`).bind(packed, ...args())
      : D.prepare(`UPDATE ${table} SET revision=revision+1,road=? WHERE revision=? AND user_id=(${live})`)
          .bind(packed, value.revision, ...args());
    if ((await change.run()).meta.changes) return { revision: value.revision + 1, road: value.road };
  }
  const row = await D.prepare(`SELECT a.revision,a.road FROM (${live}) u
    LEFT JOIN ${table} a ON a.user_id=u.id`).bind(...args()).first();
  if (!row) throw new HttpError(401, "Reopen Astra to check your account.", "session");
  return {
    ...(value !== undefined && { error: "Your private road changed on another device." }),
    revision: row.revision ?? 0, road: await decode(row.road),
  };
}
