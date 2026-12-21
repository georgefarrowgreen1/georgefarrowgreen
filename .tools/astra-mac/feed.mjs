// Plan the next signed World patch from a freshly bundled World directory.
// Prints {build,version,notes} as JSON, or "current" when the published
// patch already carries exactly these files. It signs and publishes nothing.
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
import {hostBuild} from "./numbers.mjs";

export const files=["alpine.css","astra.js","astra.svg","index.html","interface.css","mac.css","styles.css"];
// A patch must be newer than the host it lands on and than any patch before
// it. Each Mac release reserves the ninety-nine builds above its own, and the
// next Mac release is numbered at least 100 above it (numbers.mjs).
export function plan(hashes,host,live,version,news){
  if(live&&files.every(name=>live.files?.[name]?.sha256===hashes[name]))return null;
  const build=Math.max(host,live?.build||0)+1;
  if(build>host+99)throw Error("Ship a new Mac build: this one has used its ninety-nine patches.");
  const notes=news.length>300?news.slice(0,299).trimEnd()+"…":news;
  return {build,version,notes};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [world,published]=process.argv.slice(2);
  if(!world)throw Error("Usage: feed.mjs World [published world.json]");
  const hashes={};
  for(const name of files)hashes[name]=createHash("sha256").update(await readFile(join(world,name))).digest("hex");
  const release=JSON.parse(await readFile(new URL("release.json",import.meta.url),"utf8"));
  const source=await readFile(new URL("../../fitness/roof/fitness.js",import.meta.url),"utf8");
  const text=key=>JSON.parse(source.match(new RegExp("export const "+key+" = (\"(?:[^\"\\\\]|\\\\.)*\");"))[1]);
  let live=null;
  if(published){
    const raw=await readFile(published,"utf8").catch(()=>"");
    if(raw.trim())live=JSON.parse(Buffer.from(JSON.parse(raw).payload,"base64").toString());
  }
  if(String(release.build)!==String(hostBuild(release.version)))
    throw Error("release.json's build is not the one numbers.mjs gives "+release.version+".");
  const next=plan(hashes,Number(release.build),live,text("BUILD"),text("NEWS"));
  console.log(next?JSON.stringify(next):"current");
}
