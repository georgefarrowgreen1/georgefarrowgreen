import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,readFile,readdir,rm,writeFile,access} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {astraWorld,production,verify,verifyWorld,Refusal} from "../../astra-mac/sigstore.mjs";
import {envelope,pack,seal} from "../../astra-mac/patch.mjs";
import {swift} from "../../astra-mac/trust.mjs";

const mac=new URL("../../astra-mac/",import.meta.url);
const read=path=>readFile(new URL(path,mac),"utf8");
const fixtures=new URL("Tests/Sigstore/",mac);
const fixture=async name=>JSON.parse(await readFile(new URL(name+".sigstore.json",fixtures),"utf8"));
const message=await readFile(new URL("a.txt",fixtures));
const beacon={
  san:"https://github.com/sigstore-conformance/extremely-dangerous-public-oidc-beacon/.github/workflows/extremely-dangerous-oidc-beacon.yml@refs/heads/main",
  issuer:"https://token.actions.githubusercontent.com",
  repository:"https://github.com/sigstore-conformance/extremely-dangerous-public-oidc-beacon",
  ref:"refs/heads/main"
};
const trust=await production();
const refuses=(step,run)=>assert.throws(run,e=>e instanceof Refusal&&e.step===step,step);
const flip=(b64,at=10)=>{const raw=Buffer.from(b64,"base64");raw[at]^=1;return raw.toString("base64");};

test("World patches are signed keylessly: id-token only on the patch job, no stored key",async()=>{
  const flow=await readFile(new URL("../../../.github/workflows/astra-world.yml",import.meta.url),"utf8");
  assert.doesNotMatch(flow,/ASTRA_WORLD_KEY|ASTRA_PATCH_KEY|secrets\./);
  assert.equal(flow.match(/id-token:/g).length,1);
  const top=flow.slice(0,flow.indexOf("\njobs:"));
  assert.match(top,/\npermissions:\n  contents: read\n/);
  assert.doesNotMatch(top,/id-token/);
  const jobs=flow.slice(flow.indexOf("\njobs:")).split(/\n  (?=[a-z][\w-]*:\n)/).slice(1);
  assert.equal(jobs.length,1);
  assert.match(jobs[0],/^patch:\n[\s\S]*\n    permissions:\n      contents: write\n(      #.*\n)*      id-token: write\n/);
  assert.match(flow,/cosign sign-blob --yes --new-bundle-format/);
  assert.match(flow,/--rekor-url https:\/\/rekor\.sigstore\.dev/);
  assert.match(flow,/patch\.mjs" --seal/);
  assert.doesNotMatch(await read("Info.plist"),/AstraWorldKey/);
  assert.doesNotMatch(await read("Sources/Astra/World.swift"),/AstraWorldKey|Curve25519/);
});

test("Every action in the World and Mac check workflows is pinned to a commit",async()=>{
  for(const name of ["astra-world.yml","astra-mac-check.yml"]){
    const flow=await readFile(new URL("../../../.github/workflows/"+name,import.meta.url),"utf8");
    const uses=[...flow.matchAll(/uses:\s*(\S+)/g)].map(m=>m[1]);
    assert.ok(uses.length>0);
    for(const ref of uses)assert.match(ref,/^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/,name+": "+ref);
  }
});

test("world.json is uploaded last, after the blobs and the bundle",async()=>{
  const flow=await readFile(new URL("../../../.github/workflows/astra-world.yml",import.meta.url),"utf8");
  const uploads=flow.split("\n").filter(line=>/gh release upload/.test(line));
  assert.equal(uploads.length,3);
  assert.match(uploads[0],/\*\.bin/);
  assert.match(uploads[1],/manifest\.json\.sigstore\.json/);
  assert.match(uploads[2],/world\.json"? --clobber$/);
  assert.ok(flow.indexOf("--seal")<flow.indexOf("gh release upload"));
});

test("The Swift trust material is generated from the committed Sigstore trusted root",async()=>{
  const raw=await read("sigstore/trusted_root.json");
  assert.equal(await read("Sources/Astra/SigstoreTrust.swift"),swift(raw));
  assert.equal(trust.authorities.length,1);
  assert.equal(trust.authorities[0].chain.length,2);
  assert.deepEqual(trust.logs.map(l=>l.id.toString("base64")),["wNI9atQGlz+VWfO6LRygH4QUfY/8W4RFwiT5i5WRgB0="]);
});

test("The app and the reference verifier expect the same signer",async()=>{
  const source=await read("Sources/Astra/Sigstore.swift");
  for(const value of Object.values(astraWorld))assert.ok(source.includes('"'+value+'"'),value);
  assert.equal(astraWorld.san,"https://github.com/georgefarrowgreen1/georgefarrowgreen/.github/workflows/astra-world.yml@refs/heads/main");
});

test("A real GitHub Actions keyless bundle verifies with its own identity only",async()=>{
  const good=await fixture("happy-path");
  verify(message,good,{identity:beacon,trust});
  verify(message,await fixture("happy-path-v0.3-new-mediaType"),{identity:beacon,trust});
  verify(message,good,{identity:{san:beacon.san,issuer:beacon.issuer},trust});
  refuses("identity",()=>verify(message,good,{identity:astraWorld,trust}));
  refuses("identity",()=>verify(message,good,{identity:{...beacon,issuer:"https://accounts.google.com"},trust}));
  refuses("identity",()=>verify(message,good,{identity:{...beacon,ref:"refs/heads/dev"},trust}));
  const tampered=Buffer.from(message);tampered[0]^=0x20;
  refuses("digest",()=>verify(tampered,good,{identity:beacon,trust}));
  const bare=structuredClone(good);delete bare.messageSignature.messageDigest;
  refuses("signature",()=>verify(tampered,bare,{identity:beacon,trust}));
  const set=structuredClone(good);
  set.verificationMaterial.tlogEntries[0].inclusionPromise.signedEntryTimestamp=flip(set.verificationMaterial.tlogEntries[0].inclusionPromise.signedEntryTimestamp,20);
  refuses("promise",()=>verify(message,set,{identity:beacon,trust}));
  const proof=structuredClone(good);proof.verificationMaterial.tlogEntries[0].inclusionProof.hashes.reverse();
  refuses("proof",()=>verify(message,proof,{identity:beacon,trust}));
  refuses("chain",()=>verify(message,good,{identity:beacon,trust:{...trust,authorities:trust.authorities.map(a=>({...a,chain:[a.chain[1]]}))}}));
  refuses("log",()=>verify(message,good,{identity:beacon,trust:{...trust,logs:[]}}));
  const at=Number(good.verificationMaterial.tlogEntries[0].integratedTime);
  refuses("time",()=>verify(message,good,{identity:beacon,trust,now:at-3600}));
});

test("Each broken conformance bundle is refused at the step it breaks",async()=>{
  const expected={
    "bundle-from-wrong-instance":"log","checkpoint-bad-keyhint":"checkpoint","checkpoint-wrong-roothash":"checkpoint",
    "inclusion-proof-corrupted-hash":"proof","invalid-checkpoint-signature":"checkpoint","invalid-inclusion-proof":"proof",
    "message-digest-mismatch":"digest","set-invalid-signature":"promise","signature-mismatch":"signature",
    "wrong-hashedrekord-cert-and-sig":"entry","wrong-hashedrekord-entry":"entry"
  };
  const names=(await readdir(fixtures)).filter(n=>n.endsWith(".sigstore.json")).map(n=>n.replace(".sigstore.json",""));
  assert.deepEqual(names.filter(n=>!n.startsWith("happy-path")).sort(),Object.keys(expected).sort());
  for(const [name,step] of Object.entries(expected)){
    const bundle=await fixture(name);
    refuses(step,()=>verify(message,bundle,{identity:beacon,trust}));
  }
});

test("patch.mjs writes an unsigned manifest and seals only a bundle that verifies",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"astra-world-"));
  try{
    const world=join(dir,"World"),out=join(dir,"feed");
    const {mkdir}=await import("node:fs/promises");
    await mkdir(world);
    for(const name of ["alpine.css","astra.js","astra.svg","index.html","interface.css","mac.css","styles.css"])
      await writeFile(join(world,name),name);
    const payload=await pack(world,out,126201,"12.8.2","Roads.",126200);
    const manifest=JSON.parse(await readFile(join(out,"manifest.json"),"utf8"));
    assert.deepEqual(payload,await readFile(join(out,"manifest.json")));
    assert.equal(manifest.build,126201);
    assert.equal(Object.keys(manifest.files).length,7);
    await writeFile(join(out,"manifest.json.sigstore.json"),JSON.stringify(await fixture("happy-path")));
    await assert.rejects(seal(out),e=>e instanceof Refusal&&e.step==="digest");
    await assert.rejects(access(join(out,"world.json")));
    const conformance=envelope(message,await fixture("happy-path"));
    assert.equal((await verifyWorld(conformance,{identity:beacon}).catch(e=>e)).constructor,SyntaxError);
    await assert.rejects(verifyWorld(conformance),e=>e instanceof Refusal&&e.step==="identity");
  }finally{await rm(dir,{recursive:true,force:true});}
});
