import test from "node:test";
import {execFileSync} from "node:child_process";
import {existsSync} from "node:fs";
import {fileURLToPath} from "node:url";

// Astra's core modules carry JSDoc types. Check them without a build step.
const dir=fileURLToPath(new URL("../",import.meta.url));
const tsc=dir+"node_modules/typescript/bin/tsc";
test("Astra's typed core modules type-check",{skip:!existsSync(tsc)&&"typescript is not installed"},()=>{
  execFileSync(process.execPath,[tsc,"-p","tsconfig.astra.json"],{cwd:dir,stdio:"pipe"});
});
