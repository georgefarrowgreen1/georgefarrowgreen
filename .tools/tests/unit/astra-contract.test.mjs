import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {CONTRACT,FTMS,hostContract,validWrite,validChase,simulationBytes} from "../../../fitness/astra-contract.js";
import {trainerCommand,Sensors} from "../../../fitness/ride-recorder.js";
import {metalPacket} from "../../astra-mac/Web/metal.js";
import {spawn,travel} from "../../../fitness/alpine-course.js";

const root=fileURLToPath(new URL("../../../",import.meta.url));

test("The Mac host's Swift contract is generated from the engine's",()=>{
  execFileSync(process.execPath,[".tools/astra-mac/contract.mjs","--check"],{cwd:root,stdio:"pipe"});
});

test("Every terrain command the engine builds passes the host's check",()=>{
  for(let g=-12;g<=14;g+=.37)for(const crr of [0,45,72,110,180,NaN]){
    const {bytes}=trainerCommand("terrain",g,true,crr);
    assert(validWrite(bytes,FTMS.control,FTMS.service),`${g} ${crr}`);
  }
  assert.deepEqual([...simulationBytes(4.3,45).bytes],[17,0,0,174,1,45,34]);
  // Real wind and a different air coefficient stay outside contract 1.
  assert(!validWrite([17,10,0,0,0,45,34],FTMS.control,FTMS.service));
  assert(!validWrite([17,0,0,0,0,45,51],FTMS.control,FTMS.service));
  assert(!validWrite([8,3],FTMS.control,FTMS.service));
  assert(validWrite([8,1],FTMS.control,FTMS.service));
  assert(validWrite([12],FTMS.power.control,FTMS.power.service));
  assert(!validWrite([12,0],FTMS.power.control,FTMS.power.service));
});

test("A host can narrow its ranges, never widen them, and older hosts keep contract 1",()=>{
  assert.deepEqual(hostContract(null),{version:1,kind:"host",simulation:{...FTMS.simulation}});
  const narrow=hostContract({contract:{version:CONTRACT,kind:"mac",simulation:{grade:[-500,2000],crr:[50,90],wind:"x"}}});
  assert.deepEqual(narrow.simulation.grade,[-500,1000]);
  assert.deepEqual(narrow.simulation.crr,[50,90]);
  assert.deepEqual(narrow.simulation.wind,[0,0]);
  assert.equal(trainerCommand("terrain",9,narrow.simulation,45).target,9);
  assert.equal(trainerCommand("terrain",-7,narrow.simulation,45).target,-5);
  assert.equal(trainerCommand("terrain",0,narrow.simulation,120).bytes[5],90);
});

test("The gateway asks the host once and falls back when an older host refuses",async()=>{
  let asks=0;
  const old=new Sensors({describe:async()=>{asks++;throw Error("Invalid cycling service.");}});
  assert.equal((await old.contract()).version,1);
  await old.contract();
  assert.equal(asks,1);
  const mac=new Sensors({describe:async()=>({version:1,kind:"mac",simulation:{grade:[-800,800]}})});
  const stated=await mac.contract();
  assert.equal(stated.kind,"mac");
  assert.deepEqual(stated.simulation.grade,[-800,800]);
});

test("Chase packets the engine builds are within every bound the Mac host checks",()=>{
  const start={...spawn("free"),metres:4620,pose:{angle:2,spin:4,stand:0.5,tuck:0.1,line:1.55},outfit:[2,3,2,3,4]};
  const riders=Array.from({length:20},(_,i)=>({...travel({...start},i*2+3),label:"private"}));
  for(const [st,lighting] of [[start,"day"],[{...start,pick:1},"cycle"],[spawn("grandTour",-1),"night"],[spawn("lake"),"day"]]){
    const packet=JSON.parse(JSON.stringify(metalPacket(st,riders,lighting,100,false)));
    assert(validChase(packet),lighting);
  }
  const bad=JSON.parse(JSON.stringify(metalPacket(start,riders,"day",100,false)));
  bad.actors.push(...bad.actors);
  assert(!validChase(bad));
});
