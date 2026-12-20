// The database's migrations (migrations/, applied by `wrangler d1 migrations apply` before each deploy:
// .github/workflows/worker-deploy.yml). 0001 is production's schema as it was (.tools/db/prod-schema-2026-12-20.sql),
// made only where it isn't there; the rest change it from there. And nothing in functions/ makes tables any more.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { migrate, migrationFiles, migrationStatements, statements, MIGRATIONS } from "./fixtures/migrations.mjs";

const ROOT = new URL("../../../", import.meta.url);
const DUMP = readFileSync(new URL(".tools/db/prod-schema-2026-12-20.sql", ROOT), "utf8");
const PROD = DUMP.slice(DUMP.indexOf("\n\n") + 2);   // (the dump itself, after its header)
const sqlOf = (f) => readFileSync(new URL(f, MIGRATIONS), "utf8");

// sqlite_master as the dump has it: tables, indexes, triggers, views, each by name; rows with no SQL as comment lines
function dump(sql) {
  const rows = sql.prepare("SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY CASE type WHEN 'table' THEN 0 WHEN 'index' THEN 1 WHEN 'trigger' THEN 2 ELSE 3 END, name").all();
  return rows.map((r) => r.name === "sqlite_sequence" || r.name.startsWith("_cf_") ? `-- internal ${r.type} ${r.name}\n`
    : r.sql == null ? `-- ${r.type} ${r.name} ON ${r.tbl_name} (automatic)\n` : r.sql + ";\n").join("");
}
// (production's own: D1's _cf_KV is the platform's, not the schema's; a database made here doesn't have it)
const prodLessPlatform = () => PROD.replace("-- internal table _cf_KV\n", "");
const baseline = () => { const s = new DatabaseSync(":memory:"); s.exec(sqlOf("0001_baseline.sql")); return s; };

test("the dump is the one read from production", () => {
  const said = DUMP.match(/SHA-256\n-- ([0-9a-f]{64})/)[1];
  assert.equal(createHash("sha256").update(PROD).digest("hex"), said);
});

test("0001 reproduces production's schema exactly, byte for byte", () => {
  assert.equal(dump(baseline()), prodLessPlatform());
});

test("0001 applied twice, or on production's own schema, changes nothing", () => {
  const twice = baseline();
  twice.exec(sqlOf("0001_baseline.sql"));
  assert.equal(dump(twice), prodLessPlatform());
  // (production itself: its own statements, then 0001 over them)
  const prod = new DatabaseSync(":memory:");
  for (const st of statements(PROD)) prod.exec(st);
  const before = dump(prod);
  prod.exec(sqlOf("0001_baseline.sql"));
  assert.equal(dump(prod), before);
});

test("the migrations are numbered in order, with no gaps, and all apply to a fresh database (twice harmlessly)", () => {
  const files = migrationFiles();
  assert.deepEqual(files.map((f) => Number(f.slice(0, 4))), files.map((_, i) => i + 1));
  assert.deepEqual(readdirSync(MIGRATIONS).filter((f) => !files.includes(f)), [], "only numbered .sql files in migrations/");
  const s = migrate(new DatabaseSync(":memory:")), once = dump(s);
  migrate(s);
  assert.equal(dump(s), once);
  // and split as Wrangler applies them, one statement at a time, the same
  const one = new DatabaseSync(":memory:");
  for (const st of migrationStatements()) one.exec(st);
  assert.equal(dump(one), once);
  for (const f of files) assert.ok(statements(sqlOf(f)).length > 0, f);
});

test("0002 only adds: every table and index 0001 has is unchanged after it", () => {
  const before = new Map(baseline().prepare("SELECT name, sql FROM sqlite_master").all().map((r) => [r.name, r.sql]));
  const after = migrate(new DatabaseSync(":memory:")).prepare("SELECT name, sql FROM sqlite_master").all();
  for (const r of after) if (before.has(r.name)) assert.equal(r.sql, before.get(r.name), r.name);
  // (0002's 17 statements and 0003's 3, Astra's ride alerts; their automatic indexes besides)
  assert.equal(after.filter((r) => !before.has(r.name) && r.sql).length, 17 + 3);
});

// Nothing in functions/ makes or changes the schema at runtime: that's a new migration's job. A file allowed to has to
// be named here, with why.
const ALLOWED = {
  // (Wrangler's own record of the migrations applied, made where the deploy couldn't: the Worker applies migrations/ itself)
  "_migrate.js": "d1_migrations, the table Wrangler keeps",
};
const DDL = /\b(?:CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX|TRIGGER|VIEW)|ALTER\s+TABLE|DROP\s+(?:TABLE|INDEX|TRIGGER|VIEW))\b/;
function* files(dir) {
  for (const name of readdirSync(dir)) {
    const p = new URL(name, dir);
    if (statSync(p).isDirectory()) yield* files(new URL(name + "/", dir));
    else if (/\.(?:m?js|ts)$/.test(name)) yield p;
  }
}
test("no file in functions/ has CREATE TABLE, ALTER TABLE or CREATE INDEX (the schema is migrations/')", () => {
  const root = new URL("functions/", ROOT), found = [];
  for (const p of files(root)) {
    const rel = p.pathname.slice(root.pathname.length);
    if (Object.hasOwn(ALLOWED, rel)) continue;
    readFileSync(p, "utf8").split("\n").forEach((line, i) => { if (DDL.test(line)) found.push(`functions/${rel}:${i + 1}: ${line.trim().slice(0, 120)}`); });
  }
  assert.deepEqual(found, [], "make the change in a new migration (migrations/NNNN_*.sql) instead");
});
