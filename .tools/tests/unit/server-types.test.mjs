import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {existsSync, readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";

// The server's request-checking modules (sign-in, the account's routes, the owner's check) carry JSDoc types. Check
// them without a build step: any error tsc reports fails this.
const dir=fileURLToPath(new URL("../",import.meta.url));
const tsc=dir+"node_modules/typescript/bin/tsc";
const config=JSON.parse(readFileSync(dir+"tsconfig.server.json","utf8"));

// (checkJs is off, so a file is checked only while it starts with // @ts-check: one that lost it would pass unchecked)
test("each of the server's typed modules asks to be checked",()=>{
  assert.ok(config.files.length>0);
  for(const f of config.files) assert.match(readFileSync(new URL(f,"file://"+dir),"utf8"),/^\/\/ @ts-check\n/,f);
});
test("the server's typed request-checking modules type-check",{skip:!existsSync(tsc)&&"typescript is not installed"},()=>{
  try { execFileSync(process.execPath,[tsc,"-p","tsconfig.server.json"],{cwd:dir,stdio:"pipe",encoding:"utf8"}); }
  catch(e){ assert.fail("tsc -p tsconfig.server.json reported errors:\n"+(e.stdout||"")+(e.stderr||"")); }
});
