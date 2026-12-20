// The database's schema for tests: migrations/*.sql (the same files `wrangler d1 migrations apply` runs before each
// deploy), applied in order to a fresh database, as nothing in functions/ makes tables any more.
//   migrate(sql)          → sql, a node:sqlite DatabaseSync, with every migration applied
//   migrated()            → a new in-memory DatabaseSync with every migration applied
//   migrateAround(sql)    → sql with every migration's table that isn't there already, and those tables' indexes and
//                           triggers: for a test that makes a few tables of its own, smaller than the real ones, first
//   migrateD1(DB)         → a D1 binding (Miniflare's) with every migration applied, statement by statement
//   migrationFiles()      → the migrations' file names, in the order they're applied
//   migrationStatements() → each migration's statements, comments dropped, in order
import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

export const MIGRATIONS = new URL("../../../../migrations/", import.meta.url);
export const migrationFiles = () => readdirSync(MIGRATIONS).filter((f) => /^\d{4}_[\w-]+\.sql$/.test(f)).sort();
const text = (f) => readFileSync(new URL(f, MIGRATIONS), "utf8");

export function migrate(sql) {
  for (const f of migrationFiles()) sql.exec(text(f));
  return sql;
}
export const migrated = () => migrate(new DatabaseSync(":memory:"));

// (one statement per line ending in ";", a trigger's running on to its END;, as Wrangler splits them)
export function statements(sqlText) {
  const out = [];
  let cur = [];
  for (const line of sqlText.split("\n")) {
    if (!cur.length && (!line.trim() || /^\s*--/.test(line))) continue;
    cur.push(line);
    const s = cur.join("\n");
    if (!/;\s*$/.test(line)) continue;
    if (/^\s*CREATE\s+TRIGGER\b/i.test(s) && !/\bEND\s*;\s*$/i.test(s)) continue;
    out.push(s.trim());
    cur = [];
  }
  if (cur.join("").trim()) throw new Error("A migration ends mid-statement: " + cur.join("\n").slice(0, 80));
  return out;
}
export const migrationStatements = () => migrationFiles().flatMap((f) => statements(text(f)));

// (the table a statement makes, or the one its index or trigger is on)
const tableOf = (s) => (s.match(/^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?(\w+)/i) || s.match(/^CREATE\s+(?:UNIQUE\s+)?(?:INDEX|TRIGGER)\b[\s\S]*?\bON\s+["`]?(\w+)/i) || [])[1];
export function migrateAround(sql) {
  const there = new Set(sql.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name));
  for (const s of migrationStatements()) if (!there.has(tableOf(s))) sql.exec(s);
  return sql;
}

export async function migrateD1(DB) {
  for (const s of migrationStatements()) await DB.prepare(s).run();
  return DB;
}
