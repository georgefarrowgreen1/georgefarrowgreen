import {build} from "../tests/node_modules/esbuild/lib/main.js";
import {fileURLToPath} from "node:url";
import {mkdir,copyFile,readFile,appendFile} from "node:fs/promises";
import path from "node:path";
const src=fileURLToPath(new URL("./Web/",import.meta.url)),out=process.argv[2];
if(!out)throw Error("Choose a destination directory.");
await mkdir(out,{recursive:true});
for(const file of ["styles.css","interface.css","alpine.css","astra.svg"])await copyFile(path.join(src,"../../../fitness/",file),path.join(out,file));
// The signed World uses a fixed asset list. Include handoff styles in its
// local stylesheet so the Mac never needs a dynamically fetched resource.
await appendFile(path.join(out,"alpine.css"),"\n"+await readFile(path.join(src,"../../../fitness/astra-handoff.css"),"utf8"));
for(const file of ["index.html","mac.css"])await copyFile(path.join(src,file),path.join(out,file));
await build({entryPoints:[path.join(src,"app.js")],bundle:true,format:"iife",target:"safari17",outfile:path.join(out,"astra.js"),minify:true,
  define:{"import.meta.url":"document.baseURI","Worker":"undefined"}});
