// The apps' scripts and styles, minified for sending (functions/_min.js): each one's comments and spacing taken out,
// nothing renamed, into min/ at the same path (min/weather/app.js for weather/app.js), with each original's fingerprint
// (min/manifest.json). A copy is only sent while its original is still the same, so one not made again after a change
// is never sent: the original is, unminified. Run after changing any app's files, before node .tools/wxshell.mjs
// (Weather's offline copy fingerprints what's sent):  node .tools/minify.mjs
// (.tools/tests/unit/min.test.mjs says which are out of date)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const ROOT = new URL("../", import.meta.url).pathname;
// (every app's own scripts and styles, and the home page's: not the service workers, nor the libraries kept as they came)
export function sources() {
  return execSync("git ls-files -co --exclude-standard 'pigeon/*.js' 'pigeon/*.css' 'weather/*.js' 'weather/*.css' 'fitness/*.js' 'fitness/*.css' 'markets/*.js' 'markets/*.css' 'account/*.js' 'account/*.css' 'status/*.js' 'status/*.css' 'contact/*.js' 'contact/*.css' 'shared/*.js' app.js styles.css loader.js loader-portrait.js 404.js signedin.js", { cwd: ROOT })
    .toString().split("\n").filter((f) => f && !/\/sw\.js$|\/vendor\/|\.min\./.test(f) && existsSync(ROOT + f));
}
export const sha = (buf) => createHash("sha256").update(buf).digest("hex");
// The sign-in page's script: account/app.js made with SIGNIN_PAGE true (see its own words on it), and whatever that
// leaves unused taken out (what only the account's page draws, and InFlite's menu, which only it shows), again until
// nothing more goes, as taking out one thing can leave another unused. Nothing renamed, as everywhere here.
export function signinPage(src, transformSync) {
  const o = { loader: "js", format: "esm", treeShaking: true, minifySyntax: true, legalComments: "none", charset: "utf8" };
  // Sign-in owns its entire document. Expose the controller body at module scope
  // so esbuild can remove Account-only views from this specialised entry point.
  const entry = 'if (document.querySelector("script[data-account-page]")) startAccount();';
  const controller = "export function startAccount(host) {";
  if (!src.includes(entry) || !src.includes(controller) || !src.trimEnd().endsWith("return ready;\n}")) throw Error("Account entry point changed");
  src = src.replace(entry, "").replace(controller, "const host = null;").trimEnd().slice(0,-"return ready;\n}".length);
  let out = transformSync(src.replace("const IFL = (() => {", "const IFL = /* @__PURE__ */ (() => {"), { ...o, define: { SIGNIN_PAGE: "true" } }).code;
  for (let was = "", n = 0; was !== out && n < 8; n++) { was = out; out = transformSync(out, o).code; }
  return transformSync(out, { ...o, minifyWhitespace: true }).code;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) {
  // (Fitness's screens for InFlite's roof, bundled first, so the copy minified is the one made now: .tools/maxbundle.mjs)
  writeFileSync(ROOT + "fitness/roof/maxview.js", await (await import("./maxbundle.mjs")).maxBundle());
  const { transformSync } = createRequire(ROOT + ".tools/tests/package.json")("esbuild");
  const list = sources(), manifest = {};
  let before = 0, after = 0;
  rmSync(ROOT + "min", { recursive: true, force: true });
  for (const f of list) {
    const src = readFileSync(ROOT + f);
    const out = transformSync(src.toString(), { loader: f.endsWith(".css") ? "css" : "js", minifyWhitespace: true, minifySyntax: true, legalComments: "none", charset: "utf8" }).code;
    mkdirSync(ROOT + "min/" + f.slice(0, f.lastIndexOf("/") + 1), { recursive: true });
    writeFileSync(ROOT + "min/" + f, out);
    manifest[f] = sha(src);
    before += src.length; after += Buffer.byteLength(out);
  }
  // the sign-in page's own copy of the account's script (functions/_acctapp.js sends it at auth.<site>), made from
  // account/app.js as it is, and kept under its fingerprint: signinPage, below
  const from = readFileSync(ROOT + "account/app.js");
  const page = signinPage(from.toString(), transformSync);
  writeFileSync(ROOT + "min/account/signin.js", page);
  manifest["account/signin.js"] = sha(from);
  writeFileSync(ROOT + "min/manifest.json", JSON.stringify(manifest, null, 1) + "\n");
  console.log(`${list.length} files minified: ${Math.round(before / 1024)} KB → ${Math.round(after / 1024)} KB`);
}
