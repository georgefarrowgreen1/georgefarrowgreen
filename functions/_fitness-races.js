// Race records are opt-in, private and separate from the main Fitness state.
// Keep one revision per entity. Deletion drops the payload but retains its
// revision, so an older device cannot silently restore deleted GPS data.
import { HttpError } from "./_pigeon.js";

const invalid = () => {
  throw new HttpError(400, "Check the race record and try again.");
};
const finite = Number.isFinite;
const within = (x, min, max) => finite(x) && x >= min && x <= max;
function steps(rows) {
  return (
    Array.isArray(rows) &&
    rows.length > 0 &&
    rows.length <= 1500 &&
    rows.every(
      (s, i) =>
        within(s?.targetWatts, 0, 3000) &&
        within(s?.endM, 0, 1500000) &&
        s.endM > (i ? rows[i - 1].endM : 0) &&
        within(s.timeS, 0, 172800),
    )
  );
}
function valid(kind, v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  if (kind === "bike")
    return (
      typeof v.position === "string" &&
      v.position.length <= 64 &&
      finite(v.cda) &&
      v.cda >= 0.12 &&
      v.cda <= 0.9 &&
      finite(v.crr) &&
      v.crr >= 0.001 &&
      v.crr <= 0.05
    );
  if (kind === "result")
    return (
      within(v.actual, 1, 172800) &&
      within(v.raceStart, 1, 8640000000000000) &&
      Array.isArray(v.review?.splits) &&
      v.review.splits.length <= 1500 &&
      v.review.splits.every((s) => s && typeof s === "object")
    );
  const o = v.options;
  return (
    Number.isSafeInteger(v.savedAt) &&
    v.savedAt > 0 &&
    typeof v.bike === "string" &&
    v.bike.length <= 128 &&
    Array.isArray(v.coords) &&
    v.coords.length >= 2 &&
    v.coords.length <= 12000 &&
    v.coords.every(
      (p) =>
        Array.isArray(p) &&
        p.length >= 2 &&
        p.length <= 4 &&
        p.every((v) => v == null || finite(v)) &&
        finite(p[0]) &&
        finite(p[1]) &&
        Math.abs(p[0]) <= 180 &&
        Math.abs(p[1]) <= 90,
    ) &&
    within(o?.ftpWatts, 40, 650) &&
    within(o.cda, 0.12, 0.9) &&
    within(o.crr, 0.001, 0.05) &&
    within(v.distanceM, 1, 1500000) &&
    within(v.timeS, 1, 172800) &&
    (v.goalS == null || within(v.goalS, 30, 86400)) &&
    steps(v.segments) &&
    (v.cues == null || steps(v.cues)) &&
    (v.eventAt == null || (Number.isSafeInteger(v.eventAt) && v.eventAt > 0 && v.eventAt < 8640000000000000))
  );
}
export async function raceRecords(db, owner, input) {
  const { key, op, revision, value } = input || {};
  await db
    .prepare(
      "CREATE TABLE IF NOT EXISTS fx_races (user_id TEXT NOT NULL, rid TEXT NOT NULL, rev INTEGER NOT NULL, data TEXT, PRIMARY KEY(user_id,rid))",
    )
    .run();
  if (op === "list") {
    const { results } = await db
      .prepare("SELECT rid,rev,data IS NULL AS gone FROM fx_races WHERE user_id=? ORDER BY rid LIMIT 1000")
      .bind(owner)
      .all();
    return { entries: results.map((r) => ({ key: JSON.parse(r.rid), revision: r.rev, deleted: !!r.gone })) };
  }
  if (
    !Array.isArray(key) ||
    !["bike", "prediction", "result"].includes(key[0]) ||
    key.length !== (key[0] === "prediction" ? 3 : 2) ||
    (key[0] === "bike"
      ? typeof key[1] !== "string" || !key[1].trim() || key[1].length > 128
      : !Number.isSafeInteger(key[1]) || key[1] < 1) ||
    (key[0] === "prediction" && (typeof key[2] !== "string" || key[2].length > 256))
  )
    invalid();
  const id = JSON.stringify(key);
  if (op === "read") {
    const row = await db.prepare("SELECT data,rev FROM fx_races WHERE user_id=? AND rid=?").bind(owner, id).first();
    if (!row) throw new HttpError(404, "This race record is no longer available.");
    return { value: row.data ? JSON.parse(row.data) : null, revision: row.rev };
  }
  if (!["save", "delete"].includes(op) || !Number.isSafeInteger(revision) || revision < 0) invalid();
  if (op === "save" && (!valid(key[0], value) || (key[0] !== "bike" && value.savedAt !== key[1]))) invalid();
  const data = op === "delete" ? null : JSON.stringify(value);
  const result =
    revision === 0
      ? await db
          .prepare(
            "INSERT INTO fx_races(user_id,rid,rev,data) SELECT ?1,?2,1,?3 WHERE (SELECT count(*) FROM fx_races WHERE user_id=?1)<1000 ON CONFLICT DO NOTHING",
          )
          .bind(owner, id, data)
          .run()
      : await db
          .prepare("UPDATE fx_races SET rev=rev+1,data=?3 WHERE user_id=?1 AND rid=?2 AND rev=?4")
          .bind(owner, id, data, revision)
          .run();
  if (!result.meta?.changes) throw new HttpError(409, "Race library changed or is full. Refresh before saving.");
  return { revision: revision + 1 };
}
