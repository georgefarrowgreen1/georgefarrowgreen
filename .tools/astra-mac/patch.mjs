// Prepare a signed World release. This command never publishes a release.
// The private signing key stays with the operator, outside the repository.
import {createHash,generateKeyPairSync,createPrivateKey,createPublicKey,sign,verify} from "node:crypto";
import {homedir} from "node:os";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {dirname,join,resolve} from "node:path";
import {pathToFileURL} from "node:url";

const files=["alpine.css","astra.js","astra.svg","index.html","interface.css","mac.css","styles.css"];
const signingPath=process.env.ASTRA_PATCH_KEY||join(homedir(),".config/astra/world-signing.pem");
const rawPublic=key=>createPublicKey(key).export({type:"spki",format:"der"}).subarray(-32).toString("base64");
// Account recovery requires the native 10.2.1 host, including its Swift-only code display.
export async function pack(input,out,build,version,notes,key,host=102101){
  if(!Number.isSafeInteger(build)||build<host||!/^\d+\.\d+\.\d+$/.test(version)||!notes||notes.length>300)
    throw Error("Choose a numeric build, a version and a release note up to 300 characters.");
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
  const signature=sign(null,payload,key);
  if(!verify(null,payload,createPublicKey(key),signature))throw Error("Signing failed.");
  await writeFile(join(out,"world.json"),JSON.stringify({payload:payload.toString("base64"),signature:signature.toString("base64")}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [src,out,build,version,notes]=process.argv.slice(2);
  if(src==="--init"){
    const {privateKey}=generateKeyPairSync("ed25519");
    await mkdir(dirname(signingPath),{mode:0o700,recursive:true});
    await writeFile(signingPath,privateKey.export({format:"pem",type:"pkcs8"}),{mode:0o600,flag:"wx"});
    console.log(rawPublic(privateKey));
  }else{
    if(!src||!out||resolve(src)===resolve(out))throw Error("Usage: patch.mjs World output build version 'Release notes'");
    const key=createPrivateKey(await readFile(signingPath));
    const plist=await readFile(new URL("Info.plist",import.meta.url),"utf8");
    if(!plist.includes("<key>AstraWorldKey</key><string>"+rawPublic(key)+"</string>"))throw Error("Key does not match Astra.");
    await pack(src,out,Number(build),version,notes,key);
  }
}
