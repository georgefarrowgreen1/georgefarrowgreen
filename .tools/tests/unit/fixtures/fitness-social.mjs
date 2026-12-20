import { DatabaseSync } from "node:sqlite";
import { migrate } from "./migrations.mjs";
import { db } from "../../../../functions/_pigeon.js";
import { fitdb } from "../../../../functions/_fitness.js";
import { social } from "../../../../functions/_fit-social.js";

export async function fixture(alexId = "alex-internal") {
  const sql = new DatabaseSync(":memory:");
  sql.exec("PRAGMA foreign_keys=ON");
  migrate(sql);
  const statement = (q, values = []) => {
    const stmt = () => sql.prepare(q);
    return {
      bind: (...args) => statement(q, args),
      first: async () => stmt().get(...values) ?? null,
      all: async () => ({ results: stmt().all(...values) }),
      run: async () => ({ meta: stmt().run(...values) }),
      execute() {
        const s = stmt();
        return s.columns().length ? { results: s.all(...values) } : { meta: s.run(...values), results: [] };
      },
    };
  };
  const env = {
    FITNESS_HOST: "fitness.localhost",
    DB: {
      prepare: statement,
      batch: async (queries) => {
        sql.exec("BEGIN");
        try {
          const results = queries.map((q) => q.execute());
          sql.exec("COMMIT");
          return results;
        } catch (error) {
          sql.exec("ROLLBACK");
          throw error;
        }
      },
    },
  };
  await db(env);
  await fitdb(env);
  const run = (owner, op = "read", body = {}) => social(env, { id: owner }, { owner, op, ...body });
  for (const name of ["Maya Ellis", "Alex Jones", "Leo Bell"]) {
    const handle = name.split(" ")[0].toLowerCase(),
      id = handle === "alex" ? alexId : handle + "-internal";
    sql
      .prepare(
        "INSERT INTO pg_users(id,name,handle,email,pub,salt,proof_hash,vault,swift,swift_at,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
      )
      .run(id, name, handle, handle + "@example.com", "{}", "s", "p", "v", 10, 0, Date.now());
    sql
      .prepare("INSERT INTO fx_acts(user_id,id,start,sport,name,type,size,sum,added) VALUES(?,?,?,?,?,?,?,?,?)")
      .run(
        id,
        handle + "-act",
        Date.now() - 1,
        "ride",
        "Morning lanes",
        "fit",
        100,
        JSON.stringify({
          dist: 42600,
          moving: 5628,
          ascent: 268,
          avgHr: 150,
          avgPwr: 205,
          route: [
            0, 0, 2, 5, 9, 14, 25, 20, 33, 9, 56, 8, 65, 34, 72, 51, 99, 62, 72, 81, 42, 96, 18, 64, 8, 4, 2, 1,
          ],
        }),
        Date.now(),
      );
  }
  return { env, sql, run };
}
