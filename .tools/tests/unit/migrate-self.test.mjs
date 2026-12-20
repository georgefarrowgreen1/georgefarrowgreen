// functions/_migrate.js: the Worker applying migrations/ itself, where the deploy's token can't reach D1, as Wrangler
// would (the same d1_migrations table, each migration with its name in one transaction).
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrated } from "../../../functions/_migrate.js";
import { migrationsIn } from "../../db/statements.mjs";
import { MIGRATIONS } from "./fixtures/migrations.mjs";

// (D1's binding over node:sqlite: prepare/bind/run/all/first, and batch as one transaction, as D1 runs it)
function d1(sql = new DatabaseSync(":memory:")) {
  let calls = 0;
  const stmt = (q, args = []) => ({
    bind: (...a) => stmt(q, a),
    run: async () => { calls++; sql.prepare(q).run(...args); return { success: true }; },
    all: async () => { calls++; return { results: sql.prepare(q).all(...args) }; },
    first: async () => { calls++; return sql.prepare(q).get(...args) ?? null; },
    exec: () => (/^\s*(CREATE|INSERT|UPDATE|DELETE|ALTER|DROP)/i.test(q) && !args.length ? sql.exec(q) : sql.prepare(q).run(...args)),
  });
  return {
    sql, calls: () => calls,
    prepare: (q) => stmt(q),
    async batch(list) {
      calls++;
      sql.exec("BEGIN");
      try { for (const s of list) s.exec(); sql.exec("COMMIT"); } catch (e) { sql.exec("ROLLBACK"); throw e; }
      return list.map(() => ({ success: true }));
    },
  };
}
const kv = () => { const m = new Map(); return { m, get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); } }; };
const LIST = migrationsIn(MIGRATIONS);
const names = (db) => db.sql.prepare(`SELECT name FROM d1_migrations ORDER BY id`).all().map((r) => r.name);
const schema = (db) => db.sql.prepare(`SELECT type, name, sql FROM sqlite_master WHERE name NOT IN ('d1_migrations', 'sqlite_sequence', 'sqlite_autoindex_d1_migrations_1') ORDER BY name`).all();

test("a fresh database: every migration applied and recorded, then nothing more for that copy of the server", async () => {
  const DB = d1(), BIO_KV = kv(), env = { DB, BIO_KV };
  assert.deepEqual(await migrated(env, LIST), LIST.map((m) => m.name));
  assert.deepEqual(names(DB), LIST.map((m) => m.name));
  assert.equal(BIO_KV.m.get("site:migrated"), LIST.at(-1).name);
  const ref = new DatabaseSync(":memory:");
  for (const m of LIST) for (const s of m.statements) ref.exec(s);
  assert.deepEqual(schema(DB), ref.prepare(`SELECT type, name, sql FROM sqlite_master WHERE name <> 'sqlite_sequence' ORDER BY name`).all());
  const before = DB.calls();
  assert.deepEqual(await migrated({ DB, BIO_KV }, LIST), LIST.map((m) => m.name), "the same answer, not asked again");
  assert.equal(DB.calls(), before);
});

test("a new copy of the server: KV says done, so the database isn't asked", async () => {
  const DB = d1(), BIO_KV = kv();
  await migrated({ DB, BIO_KV }, LIST);
  const again = d1(DB.sql);
  assert.deepEqual(await migrated({ DB: again, BIO_KV }, LIST), []);
  assert.equal(again.calls(), 0);
});

test("only the missing one is applied (production as it was: 0001 recorded, 0002 not), and an older version never marks KV back", async () => {
  const DB = d1(), BIO_KV = kv();
  await migrated({ DB, BIO_KV }, LIST.slice(0, 1));
  assert.deepEqual(names(DB), [LIST[0].name]);
  assert.deepEqual(await migrated({ DB: d1(DB.sql), BIO_KV }, LIST), LIST.slice(1).map((m) => m.name));
  assert.equal(BIO_KV.m.get("site:migrated"), LIST.at(-1).name);
  assert.deepEqual(await migrated({ DB: d1(DB.sql), BIO_KV }, LIST.slice(0, 1)), []);
  assert.equal(BIO_KV.m.get("site:migrated"), LIST.at(-1).name);
});

test("applied by Wrangler already (its rows there, KV empty): nothing run again", async () => {
  const DB = d1(), BIO_KV = kv();
  await migrated({ DB, BIO_KV: kv() }, LIST);
  assert.deepEqual(await migrated({ DB: d1(DB.sql), BIO_KV }, LIST), []);
  assert.deepEqual(names(DB), LIST.map((m) => m.name));
});

test("another copy got there first: its batch rolls back and that's a migration done", async () => {
  const DB = d1(), BIO_KV = kv();
  const extra = [...LIST, { name: "9999_test.sql", statements: ["CREATE TABLE t9 (a INTEGER);", "ALTER TABLE t9 ADD COLUMN b INTEGER;"] }];
  await migrated({ DB, BIO_KV: kv() }, extra);
  // (a copy that read d1_migrations before the other wrote 9999's row: it tries it again)
  const racing = d1(DB.sql), real = racing.prepare;
  let hid = true;
  racing.prepare = (q) => (hid && /^SELECT name FROM "d1_migrations"$/.test(q) ? (hid = false, { all: async () => ({ results: LIST.map((m) => ({ name: m.name })) }) }) : real(q));
  assert.deepEqual(await migrated({ DB: racing, BIO_KV }, extra), []);
  assert.deepEqual(DB.sql.prepare(`PRAGMA table_info(t9)`).all().map((c) => c.name), ["a", "b"]);
});

test("a migration that fails: nothing of it kept, the error thrown, and tried again on the next request", async () => {
  const DB = d1(), BIO_KV = kv(), env = { DB, BIO_KV };
  const bad = [...LIST, { name: "9999_bad.sql", statements: ["CREATE TABLE half (a INTEGER);", "ALTER TABLE nowhere ADD COLUMN b INTEGER;"] }];
  await assert.rejects(migrated(env, bad), /nowhere/);
  assert.equal(DB.sql.prepare(`SELECT count(*) n FROM sqlite_master WHERE name = 'half'`).get().n, 0);
  assert.ok(!names(DB).includes("9999_bad.sql"));
  assert.notEqual(BIO_KV.m.get("site:migrated"), "9999_bad.sql");
  await assert.rejects(migrated(env, bad), /nowhere/, "asked again, not the first answer kept");
});

test("none bundled (the repository, tests, the local stack) or no database: nothing", async () => {
  assert.deepEqual(await migrated({ DB: d1() }), []);
  assert.deepEqual(await migrated({}, LIST), []);
});

test("a check cut short with its request (a phone dropping it) never fails the requests alongside it", async () => {
  const DB = d1(), BIO_KV = kv(), real = DB.prepare;
  let first = true;
  // (the cancelled request's first database read never comes back to it; the others' do)
  const env = { DB: { ...DB, prepare: (q) => {
    const s = real(q);
    if (!first) return s;
    first = false;
    return { ...s, run: async () => { throw new Error("This promise was created by a request that has since ended"); } };
  } }, BIO_KV };
  const [cut, other] = await Promise.allSettled([migrated(env, LIST), migrated(env, LIST)]);
  assert.equal(cut.status, "rejected");
  assert.equal(other.status, "fulfilled");
  assert.deepEqual(names(DB), LIST.map((m) => m.name));
  assert.deepEqual(await migrated(env, LIST), other.value, "the next request has the answer");
});
