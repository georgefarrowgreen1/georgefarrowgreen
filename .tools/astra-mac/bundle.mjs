import {build} from "../tests/node_modules/esbuild/lib/main.js";
import {fileURLToPath} from "node:url";
import {mkdir,copyFile} from "node:fs/promises";
import path from "node:path";
const src=fileURLToPath(new URL("./Web/",import.meta.url)),out=process.argv[2];
if(!out)throw Error("Choose a destination directory.");
await mkdir(out,{recursive:true});
for(const file of ["styles.css","interface.css","alpine.css","astra.svg"])await copyFile(path.join(src,"../../../fitness/",file),path.join(out,file));
for(const file of ["index.html","mac.css"])await copyFile(path.join(src,file),path.join(out,file));
await build({entryPoints:[path.join(src,"app.js")],bundle:true,format:"iife",target:"safari17",outfile:path.join(out,"astra.js"),minify:true,
  define:{"import.meta.url":"document.baseURI","Worker":"undefined"}});
