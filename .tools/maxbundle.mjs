// Fitness 12's screens for InFlite's roof: fitness/roof/maxview.js, made from fitness/roof/maxview.src.js and the
// screens it imports (fitness/max-*.js, which the standalone app loads as they are) as one file, so Fitness's module
// keeps to the root worker's 60 files. What the source imports from the module itself (./x.js, ./todayview.js) and the
// route planner (../routes-live.js, ../routes-training.js) stay imports. Run by node .tools/minify.mjs before it
// minifies; node .tools/maxbundle.mjs alone makes it too. (.tools/tests/unit/fitness-max.test.mjs says if it's stale.)
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const ROOT = new URL("../", import.meta.url).pathname;
const SRC = ROOT + "fitness/roof/maxview.src.js", OUT = ROOT + "fitness/roof/maxview.js";
const KEEP = new Set(["./x.js", "./todayview.js", "../routes-live.js", "../routes-training.js"]);
const HEAD = "// Made by .tools/maxbundle.mjs from maxview.src.js and ../max-*.js: change those, then run node .tools/minify.mjs.\n";

export async function maxBundle() {
  const { build } = createRequire(ROOT + ".tools/tests/package.json")("esbuild");
  const out = await build({
    entryPoints: [SRC], bundle: true, format: "esm", write: false, charset: "utf8", legalComments: "none", target: "es2022",
    plugins: [{ name: "keep", setup(b) { b.onResolve({ filter: /^\.\.?\// }, (a) => (a.importer === SRC && KEEP.has(a.path) ? { path: a.path, external: true } : undefined)); } }],
    logLevel: "silent",
  });
  return HEAD + out.outputFiles[0].text;
}
export const maxBundleStale = async () => { try { return readFileSync(OUT, "utf8") !== await maxBundle(); } catch (_) { return true; } };

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  writeFileSync(OUT, await maxBundle());
  console.log("fitness/roof/maxview.js made");
}
