// A migration's statements, as Wrangler splits them: one per line ending in ";", a trigger's running on to its END;,
// blank lines and "--" comment lines between statements dropped. Shared by the Workers' build (.tools/workers/build.mjs,
// which bundles migrations/ for functions/_migrate.js) and the tests (unit/fixtures/migrations.mjs).
import { readFileSync, readdirSync } from "node:fs";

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

// migrations/ (a file: URL to the folder) → [{ name, statements }], in the order they're applied
export function migrationsIn(dir) {
  return readdirSync(dir).filter((f) => /^\d{4}_[\w-]+\.sql$/.test(f)).sort()
    .map((name) => ({ name, statements: statements(readFileSync(new URL(name, dir), "utf8")) }));
}
