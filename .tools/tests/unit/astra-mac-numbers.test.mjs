import test from "node:test";
import assert from "node:assert/strict";
import {readFile,readdir,mkdtemp,mkdir,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {hostBuild,minimumHost,nativeActions,contracts,fingerprint,bridgeFloor} from "../../astra-mac/numbers.mjs";
import {swift} from "../../astra-mac/contract.mjs";
import {pack} from "../../astra-mac/patch.mjs";
import {plan,files} from "../../astra-mac/feed.mjs";

const mac=name=>readFile(new URL("../../astra-mac/"+name,import.meta.url),"utf8");

test("12.9.1 keeps the build riders have installed; later versions never collide",()=>{
  // Shipped with the old rule (major·10000 + feature·1000 + minor·100).
  assert.equal(hostBuild("12.9.1"),129100);
  assert.equal(hostBuild("12.0.1"),120100);
  // Under the old rule both were 130100.
  assert.equal(hostBuild("12.10.1"),12100100);
  assert.equal(hostBuild("13.0.1"),13000100);
  assert.equal(hostBuild("12.9.2"),12090200);
  const seen=new Map();
  let last=129199;  // the highest patch a 12.9.1 host can be given
  for(const major of [12,13,14])for(let feature=0;feature<=99;feature++)for(let minor=0;minor<=99;minor++){
    if(major===12&&(feature<9||feature===9&&minor<=1))continue;
    const version=`${major}.${feature}.${minor}`,build=hostBuild(version);
    assert(!seen.has(build),version+" repeats "+seen.get(build));
    seen.set(build,version);
    // Strictly above every earlier build and the ninety-nine patches it reserves.
    assert(build>last+(last===129199?0:99),version);
    last=build;
  }
  assert.throws(()=>hostBuild("12.100.1"));
  assert.throws(()=>hostBuild("12.9"));
});

test("release.json, Info.plist and the published download carry the version's build",async()=>{
  const release=JSON.parse(await mac("release.json"));
  assert.equal(release.build,String(hostBuild(release.version)));
  assert.match(await mac("Info.plist"),new RegExp(`<key>CFBundleVersion</key><string>${release.build}</string>`));
  assert.match(await mac("Info.plist"),new RegExp(`<key>CFBundleShortVersionString</key><string>${release.version.replace(/\./g,"\\.")}</string>`));
});

test("a 12.9.1 app takes the patches meant for it after the change of rule",()=>{
  const hashes=Object.fromEntries(files.map((name,i)=>[name,String(i).repeat(64)]));
  const live=build=>({build,files:Object.fromEntries(files.map(name=>[name,{sha256:"f".repeat(64)}]))});
  // The app's own test (WorldStore.decode and candidate): minimumHost <= host
  // and build > max(host, highest patch so far).
  const accepts=(host,highest,patch)=>patch.minimumHost<=host&&patch.build>Math.max(host,highest);
  const next=hostBuild("12.10.1");
  const patch=plan(hashes,next,live(129105),"12.3.1","Roads.");
  assert.equal(patch.build,next+1);
  assert(accepts(129100,129105,{...patch,minimumHost:bridgeFloor}),"ride code that needs nothing new");
  assert(!accepts(129100,129105,{...patch,minimumHost:next}),"ride code that needs 12.10.1");
  assert(accepts(next,129105,{...patch,minimumHost:next}));
  // Patches for the old host still go out under 12.9.1.
  assert.equal(plan(hashes,129100,live(129101),"12.2.2","Roads.").build,129102);
});

test("every native action the ride sends and the host answers has a first build",async()=>{
  const host=await mac("Sources/Astra/Host.swift");
  const body=host.slice(host.lastIndexOf("func userContentController"));
  const handled=new Set([...body.slice(0,body.indexOf("\n  func ",10)).matchAll(/case ((?:"[A-Za-z]+"(?:, )?)+):/g)]
    .flatMap(m=>[...m[1].matchAll(/"([A-Za-z]+)"/g)].map(n=>n[1])));
  for(const op of ["open","send","close"])handled.delete(op);  // relay operations, not actions
  const sent=new Set();
  for(const name of await readdir(new URL("../../astra-mac/Web/",import.meta.url)))if(name.endsWith(".js")){
    const text=await mac("Web/"+name);
    for(const m of text.matchAll(/native\("([A-Za-z]+)"/g))sent.add(m[1]);
    for(const m of text.matchAll(/action:"([A-Za-z]+)"/g))sent.add(m[1]);
  }
  for(const m of (await readFile(new URL("../../../fitness/alpine.js",import.meta.url),"utf8")).matchAll(/postMessage\(\{action:"([A-Za-z]+)"/g))sent.add(m[1]);
  assert(handled.size>15&&sent.has("metalFrame")&&sent.has("contract"));
  for(const name of [...handled,...sent])
    assert(Number.isSafeInteger(nativeActions[name]),`List "${name}" in numbers.mjs with the first Mac build that answers it.`);
  const release=JSON.parse(await mac("release.json"));
  for(const build of [...Object.values(nativeActions),...Object.values(contracts)])
    assert(build>=bridgeFloor&&build<=Number(release.build));
});

test("this checkout's Contract.swift is a listed contract",async()=>{
  assert.equal(await mac("Sources/Astra/Contract.swift"),swift());
  assert(contracts[fingerprint(swift())],"List the new Contract.swift in numbers.mjs with the Mac build that ships it.");
});

test("minimumHost follows the native calls and contract the ride needs",()=>{
  const contract=swift();
  assert.equal(minimumHost('n("ready");n("metalFrame",{})',contract),bridgeFloor);
  const later={...nativeActions,brakeSteer:13000100};
  assert.equal(minimumHost('n("ready")',contract,later),bridgeFloor);
  assert.equal(minimumHost('n("ready");n("brakeSteer",{on:1})',contract,later),13000100);
  assert.equal(minimumHost('n("ready")',contract,later,{[fingerprint(contract)]:12100100}),12100100);
  assert.throws(()=>minimumHost('n("ready")',contract+"// changed"),/contract/);
});

test("patch.mjs writes the derived minimumHost and refuses a patch below it",async()=>{
  const dir=await mkdtemp(join(tmpdir(),"astra-numbers-"));
  try{
    const world=join(dir,"World");
    await mkdir(world);
    for(const name of files)await writeFile(join(world,name),name==="astra.js"?'n("ready");n("metalFrame",{})':name);
    await pack(world,join(dir,"a"),129102,"12.2.2","Roads.");
    assert.equal(JSON.parse(await readFile(join(dir,"a","manifest.json"),"utf8")).minimumHost,bridgeFloor);
    await assert.rejects(pack(world,join(dir,"b"),12100100,"12.2.2","Roads.",12100100),/needs Astra for Mac build 12100100/);
  }finally{await rm(dir,{recursive:true,force:true});}
});
