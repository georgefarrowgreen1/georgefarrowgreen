// Prepare a World release. This command never signs or publishes anything:
// there is no signing key. The Astra World patch workflow signs the manifest
// keylessly with Sigstore (cosign, GitHub Actions OIDC) and publishes it.
//   node patch.mjs World out build version 'Release notes'
//     writes out/<sha256>.bin for each file and out/manifest.json, unsigned
//   node patch.mjs --seal out
//     joins out/manifest.json and the bundle cosign wrote,
//     out/manifest.json.sigstore.json, into out/world.json, and refuses unless
//     that verifies exactly as the Mac app will (sigstore.mjs)
import {createHash} from "node:crypto";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {verifyWorld} from "./sigstore.mjs";
import {swift} from "./contract.mjs";
import {minimumHost} from "./numbers.mjs";

const files=["alpine.css","astra.js","astra.svg","index.html","interface.css","mac.css","styles.css"];
// minimumHost is the oldest Mac build that answers every native call the
// ride makes and enforces its contract (numbers.mjs). An older app refuses
// the patch and keeps its own engine.
export async function pack(input,out,build,version,notes,host){
  host??=minimumHost(await readFile(join(input,"astra.js"),"utf8"),swift());
  if(!Number.isSafeInteger(build)||!/^\d+\.\d+\.\d+$/.test(version)||!notes||notes.length>300)
    throw Error("Choose a numeric build, a version and a release note up to 300 characters.");
  if(build<=host)throw Error("This ride needs Astra for Mac build "+host+" or later. Ship that Mac build before patch "+build+".");
  const manifest={product:"ai.inflite.astra.world",bridge:1,minimumHost:host,build,version,notes,files:{}};
  await mkdir(out,{recursive:true});
  for(const name of files){
    const content=await readFile(join(input,name));
    if(!content.length||content.length>8388608)throw Error("Unexpected asset size for "+name);
    const sha256=createHash("sha256").update(content).digest("hex");
    await writeFile(join(out,sha256+".bin"),content);
    manifest.files[name]={sha256,bytes:content.length};
  }
  const payload=Buffer.from(JSON.stringify(manifest));
  await writeFile(join(out,"manifest.json"),payload);
  return payload;
}
// world.json: the manifest's exact bytes and the Sigstore bundle for them.
export function envelope(payload,bundle){
  return JSON.stringify({payload:Buffer.from(payload).toString("base64"),bundle});
}
export async function seal(out,options){
  const payload=await readFile(join(out,"manifest.json"));
  const bundle=JSON.parse(await readFile(join(out,"manifest.json.sigstore.json"),"utf8"));
  const world=envelope(payload,bundle);
  if(Buffer.byteLength(world)>=65536)throw Error("world.json is over the app's 64 KiB limit.");
  const manifest=await verifyWorld(world,options);
  await writeFile(join(out,"world.json"),world);
  return manifest;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [src,out,build,version,notes]=process.argv.slice(2);
  if(src==="--seal"){
    if(!out)throw Error("Usage: patch.mjs --seal output");
    const manifest=await seal(out);
    console.log("Sealed World "+manifest.version+", build "+manifest.build);
  }else{
    if(!src||!out||resolve(src)===resolve(out))throw Error("Usage: patch.mjs World output build version 'Release notes'");
    await pack(src,out,Number(build),version,notes);
  }
}
