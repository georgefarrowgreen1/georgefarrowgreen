import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {Sensors,trainerReports,readinessRows,graphicsCheck,checkCompanion} from "../../../fitness/ride-recorder.js";

const view=(...bytes)=>new DataView(Uint8Array.from(bytes).buffer);
const byName=rows=>Object.fromEntries(rows.map(([name,...value])=>[name,value]));

test("The live and setup trainer checks use the same fresh power window and expose no identifiers",()=>{
  const sensors=new Sensors({requestDevice:assert.fail});
  const item={values:{},device:{name:"Private bike",id:"Private id"},control:{replies:[90,72]}};
  sensors.devices.set("trainer",item);
  assert.equal(trainerReports(undefined,0),undefined);
  assert.equal(trainerReports(item,10).fresh,false);
  for(let i=0;i<=8;i++)sensors.read(item,"trainer",view(65,0,0,0),i*250);
  sensors.read(item,"trainer",view(1,2,135),2100);
  const report=trainerReports(item,2200);
  assert.deepEqual(report,{fresh:true,reply:72,rate:4,watts:true,irregular:false});
  let rows=byName(readinessRows(sensors,{},null,2200));
  assert.equal(rows.Trainer[0],"4.0 Hz");
  assert.match(rows.Bluetooth[1],/strength unavailable/);
  assert(!JSON.stringify(rows).includes("Private"));
  assert.equal(byName(readinessRows(sensors,{},null,3600)).Trainer[0],"1.6 s ago");
  assert.equal(trainerReports(item,6000).fresh,false);
  rows=byName(readinessRows(sensors,{},null,6000));
  assert.equal(rows.Trainer[0],"No data");
  assert.equal(rows.Bluetooth[0],"Data gap");
  sensors.read(item,"trainer",view(65,0,0,0),6200);
  assert.equal(trainerReports(item,6200).rate,undefined,"Do not bridge a stale gap");
});

test("Review the weakest recent signal only, distinguish a reachable service from a connected phone",()=>{
  const sensors=new Sensors({requestDevice:assert.fail});
  sensors.devices.set("power",{infoAt:80,info:{rssi:-89}});
  sensors.devices.set("heart",{infoAt:90,info:{rssi:-55}});
  const setup={companion:true,rate:90};
  const result={service:{ms:350,sharing:false},fps:39};
  const rows=byName(readinessRows(sensors,setup,result,1000));
  assert.equal(rows.Bluetooth[0],"-89 dBm");
  assert.match(rows.Bluetooth[1],/power meter/);
  assert.equal(rows.Internet[2],true);
  assert.equal(rows.Graphics[2],true);
  assert.equal(rows.Companion[0],"Service online");
  assert.match(rows.Companion[1],/Linking starts/);
  result.service.sharing=true;
  assert.equal(byName(readinessRows(sensors,setup,result,1000)).Companion[0],"In use");
  const later=byName(readinessRows(sensors,{...setup,offline:true},result,18000));
  assert.match(later.Bluetooth[1],/strength unavailable/);
  assert.equal(later.Internet[0],"Offline");
  assert.equal(later.Companion[0],"Offline");
  assert.equal(byName(readinessRows(sensors,setup,{},1000)).Graphics[0],"Unavailable");
});

test("Astra-only pre-ride checks do not report unavailable group services as connection faults",()=>{
  const sensors=new Sensors({requestDevice:assert.fail});
  const setup={astraAccount:true,offline:true,rate:60};
  const rows=byName(readinessRows(sensors,setup,{fps:60},1000));
  assert.deepEqual(Object.keys(rows),["Trainer","Bluetooth","Graphics"]);
  assert.equal(rows.Graphics[0],"60 fps");
  assert.equal(rows.Trainer[0],"Optional");
  assert.equal(rows.Bluetooth[0],"No sensors");
  assert.doesNotMatch(JSON.stringify(rows),/offline|reconnect|companion/i);
});

test("A Companion service check cannot publish, reveal telemetry, alter a command or inspect another account",async t=>{
  const {sql,env}=await fixture();
  t.after(()=>sql.close());
  const check=(user="alex-internal")=>astra(env,user,{op:"companion",action:"check",owner:"alex-internal"});
  const snapshot=()=>sql.prepare("SELECT * FROM fs_astra_display").all();
  assert.deepEqual(await check(),{ready:true,sharing:false});
  assert.deepEqual(snapshot(),[]);
  sql.prepare("INSERT INTO fs_astra_display(owner,id,updated,payload,seq,command) VALUES(?,?,?,?,?,?)")
    .run("alex-internal","private",Date.now(),'{"pwr":123}',7,'{"kind":"pause"}');
  const before=snapshot();
  assert.deepEqual(await check(),{ready:true,sharing:true});
  assert.deepEqual(await check("maya-internal"),{ready:true,sharing:false});
  assert.deepEqual(snapshot(),before);
  sql.exec("UPDATE fs_astra_display SET updated=0");
  const stale=snapshot();
  assert.deepEqual(await check(),{ready:true,sharing:false});
  assert.deepEqual(snapshot(),stale);
});

test("Network check sends only the owner-scoped read-only operation and rejects stale replies",async t=>{
  let delay=0,reply={ready:true,sharing:false,secret:"never display"};
  t.mock.method(performance,"now",()=>delay);
  t.mock.method(globalThis,"fetch",async(path,options)=>{
    assert.equal(path,"/api/fitness/astra");
    assert.equal(options.headers["X-Inflite-Route-Owner"],"test");
    assert.deepEqual(JSON.parse(options.body),{op:"companion",action:"check"});
    delay+=118;
    return Response.json(reply);
  });
  const controller=new AbortController();
  assert.deepEqual(await checkCompanion("test",controller.signal),{ms:118,sharing:false});
  reply={ready:true};
  assert.equal(await checkCompanion("test",controller.signal),null);
  reply={ready:true,sharing:true};
  const pending=checkCompanion("test",controller.signal);
  controller.abort();
  assert.equal(await pending,null);
});

test("Light graphics test counts completed GPU work and releases outstanding frames on cancellation",async t=>{
  let pending,submissions=0,disposed=0,fences=0,polls=0;
  const gl={
    isContextLost:()=>false,clearColor(){},clear(){},flush(){},
    fenceSync(){submissions++;fences++;assert.equal(fences,1);return {};},
    clientWaitSync:()=>++polls%2,TIMEOUT_EXPIRED:1,WAIT_FAILED:2,
    deleteSync(){fences--;},
    getExtension:()=>({loseContext(){disposed++;}})
  };
  const globals={
    document:{hidden:false,createElement:()=>({setAttribute(){},append(){},getContext:()=>gl})},
    requestAnimationFrame:fn=>{pending=fn;return 1;},cancelAnimationFrame:()=>pending=null
  };
  for(const [name,value] of Object.entries(globals)){
    const original=globalThis[name];
    globalThis[name]=value;
    t.after(()=>{if(original===undefined)delete globalThis[name];else globalThis[name]=original;});
  }
  const controller=new AbortController();
  const check=graphicsCheck(controller.signal);
  for(let ms=0;ms<=800;ms+=20)pending(ms);
  assert.equal(await check,25);
  assert.equal(submissions,20);
  assert.equal(fences,0);
  const interrupted=graphicsCheck(controller.signal);
  pending(900);
  controller.abort();
  assert.equal(await interrupted,null);
  assert.equal(pending,null);
  assert.equal(disposed,2);
  assert.equal(fences,0);
});
