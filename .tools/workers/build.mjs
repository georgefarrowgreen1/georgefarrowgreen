// The site as a Worker (wrangler.worker.jsonc): the functions/ folder compiled into one Worker with file-based routing
// (its file routes, [[path]] and _middleware.js, ctx.params and ctx.next()), with what ctx.next() passes on served from
// the static assets (env.ASSETS), through the Worker. → .tools/workers/dist/index.js (not kept in the repository)
//   node .tools/workers/build.mjs
import { spawnSync } from "node:child_process";
import { existsSync, statSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { MADE_FROM } from "../../functions/_min.js";
import { SOURCES, readAppBuild } from "../../functions/_version.js";
import { HOME_FILES } from "../../functions/_minfresh.js";
import { migrationsIn } from "../db/statements.mjs";
const ROOT = new URL("../../", import.meta.url).pathname, OUT = `${ROOT}.tools/workers/dist`;
const local = `${ROOT}.tools/tests/node_modules/.bin/wrangler`;
const [cmd, pre] = existsSync(local) ? [local, []] : ["npx", ["--yes", "wrangler@4.171.0"]];
const date = /"compatibility_date": "([^"]+)"/.exec(readFileSync(`${ROOT}wrangler.worker.jsonc`, "utf8"))?.[1];
// (which minified copies are still of their files, known now, for the Worker: functions/_minfresh.js, put back after)
const FRESH_JS = `${ROOT}functions/_minfresh.js`, was = readFileSync(FRESH_JS, "utf8");
// (the database's migrations, for the Worker to apply any production hasn't had: functions/_migrations.js, put back after)
const MIGRATIONS_JS = `${ROOT}functions/_migrations.js`, wasMigrations = readFileSync(MIGRATIONS_JS, "utf8");
const migrations = migrationsIn(new URL("migrations/", `file://${ROOT}`));
const manifest = existsSync(`${ROOT}min/manifest.json`) ? JSON.parse(readFileSync(`${ROOT}min/manifest.json`, "utf8")) : {};
// (a copy made from another file, the sign-in page's script, current while that file is as it was made from: functions/_min.js MADE_FROM)
const src = (f) => MADE_FROM[f] || f;
const fresh = Object.entries(manifest).filter(([f, sum]) => existsSync(`${ROOT}min/${f}`) && existsSync(`${ROOT}${src(f)}`)
  && createHash("sha256").update(readFileSync(`${ROOT}${src(f)}`)).digest("hex") === sum).map(([f]) => f).sort();
const stale = Object.keys(manifest).length - fresh.length;
const homeStamps = Object.fromEntries(HOME_FILES.map(file => {
  const path = fresh.includes(file) ? `min/${file}` : file;
  return [file, createHash("sha256").update(readFileSync(ROOT + path)).digest("hex").slice(0, 12)];
}));
const appBuilds = Object.fromEntries(Object.entries(SOURCES).map(([app, [path, name]]) => {
  const build = readAppBuild(readFileSync(ROOT + path.slice(1), "utf8"), name);
  if (!build) throw new Error("Missing release number in " + path);
  return [app, build];
}));
let r;
try {
  writeFileSync(FRESH_JS, was
    .replace(/^export const FRESH = null;$/m, `export const FRESH = new Set(${JSON.stringify(fresh)});`)
    .replace(/^export const APP_BUILDS = null;$/m, `export const APP_BUILDS = ${JSON.stringify(appBuilds)};`)
    .replace(/^export const HOME_STAMPS = null;$/m, `export const HOME_STAMPS = ${JSON.stringify(homeStamps)};`));
  writeFileSync(MIGRATIONS_JS, wasMigrations.replace(/^export const MIGRATIONS = null;$/m, `export const MIGRATIONS = ${JSON.stringify(migrations)};`));
  r = spawnSync(cmd, [...pre, "pages", "functions", "build", "--outdir", OUT, "--compatibility-date", date], { cwd: ROOT, stdio: "inherit" });
} finally { writeFileSync(FRESH_JS, was); writeFileSync(MIGRATIONS_JS, wasMigrations); }
if (r.status !== 0) process.exit(r.status || 1);
console.log(`Minified copies sent: ${fresh.length}${stale ? ` (${stale} out of date, sent as they are: node .tools/minify.mjs)` : ""}`);
const js = `${OUT}/index.js`, size = statSync(js).size, gz = gzipSync(readFileSync(js)).length;
console.log(`The site's Worker: ${js} (${(size / 1048576).toFixed(2)} MB, ${(gz / 1048576).toFixed(2)} MB gzipped; a Worker may be 10 MB gzipped)`);
