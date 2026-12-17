import test from "node:test";
import assert from "node:assert/strict";
import { publicRoute, quickReady, ridePreferences, validPreferences } from "../../../fitness/astra-preferences.js";
import { setupSnapshot, roadCopy, restoreRoad, roadRequest } from "../../../fitness/astra-garage.js";
import { Sensors, readinessRows } from "../../../fitness/ride-recorder.js";
import { circuits, projectCourse } from "../../../fitness/alpine-course.js";
import { summits } from "../../../fitness/astra-expeditions.js";
import { continentRoutes } from "../../../fitness/astra-continent.js";
import { checkGarageUpdate } from "../../../functions/_astra-setup.js";

const display = {quality:"balanced",rate:90,density:"regular",season:"winter",lighting:"gold",sky:"snow",
  distance:1.6,height:.62,comfort:true,hud:["distance","elevation"],fps:false};
const sensors = { wheelMM:2091, terrainScale:75 };
const preferences = {display,sensors,favorites:[{route:"summit0",dir:-1}]};

test("Only public road identifiers, visual settings and non-identifying sensor preferences enter the shared setup", () => {
  for(const id of [...Object.keys(circuits), ...summits.map(s => s.key), ...continentRoutes.map(r => r.id)])
    assert.ok(publicRoute(id),id);
  assert.ok(validPreferences(preferences));
  const setup = setupSnapshot({preferences});
  assert.deepEqual(setup.preferences,preferences);
  assert.notEqual(setup.preferences.sensors,sensors);
  checkGarageUpdate({revision:1,setup});
  for (const change of [
    {sensors:{...sensors,id:"private"}}, {sensors:{...sensors,remember:true}}, {sensors:{...sensors,wheelMM:4000}},
    {display:{...display,rate:800}}, {display:{...display,owner:"elsewhere"}},
    {favorites:[{route:"imported",dir:1}]}, {favorites:[{route:"lake",dir:1,name:"Private road"}]},
    {favorites:Array(9).fill({route:"lake",dir:-1})}, {weight:75}, {key:"invalid"}
  ]) {
    const invalid = {...preferences,...change};
    assert.throws(() => checkGarageUpdate({revision:1,setup:{...setup,preferences:invalid}}),{status:400});
    assert.equal(setupSnapshot({preferences:invalid}).preferences,undefined);
  }
});

test("A quick launch requires a recent eligible solo setup and actual power from a trusted connection", async () => {
  const data = {display,sensors,last:{route:"pass1",dir:1,name:"Col du Soleil",auto:true,at:42},onboarded:true,
    favorites:[{route:"summit1",dir:-1,name:"Col de Lumière"},{route:"imported",name:"Secret",dir:1}]};
  const storage = {async get([key,owner]) {assert.equal(key,"astra-preferences");return owner==="guest"?data:null;}};
  const {last,favorites} = await ridePreferences(storage,"guest");
  assert.deepEqual(favorites,[data.favorites[0]]);
  assert.equal((await ridePreferences(storage,"other")).last,null);
  const devices = new Map();
  const ready=(value=last,time=50)=>quickReady(value,devices,4000,time);
  assert.equal(ready(),false);
  const pwr={n:100,now:3900};
  devices.set("trainer",{values:{pwr}});
  assert.equal(ready(),true);
  for(const change of [{auto:false},{route:"private"},{at:90},{workout:"intervals"}])
    assert.equal(ready({...last,...change}),false);
  assert.equal(ready(last,8*86400000),false);
  pwr.n=0;
  assert.equal(ready(),false);
  pwr.n=250;pwr.now=1000;
  assert.equal(ready(),false);
});

test("Web reconnect uses only the approved device and never prompts when a grant is missing", async () => {
  let listed=0,opened=0;
  const approved = {id:"approved",gatt:{connect(){opened++;throw Error("Fixture paired");}, disconnect(){}}};
  const bluetooth = {requestDevice:assert.fail,async getDevices(){listed++;return [{id:"other"},approved];}};
  const links = new Sensors(bluetooth,true);
  const pair = id=>links.pair("heart",assert.fail,assert.fail,id);
  await assert.rejects(pair("revoked"),/Pair this sensor/);
  await assert.rejects(pair("approved"),/Fixture paired/);
  delete bluetooth.getDevices;
  await assert.rejects(pair("approved"),/Pair this sensor/);
  assert.equal(listed,2);
  assert.equal(opened,1);
  assert.equal(links.pending.size,0);
});

test("Astra-only readiness measures the account cloud without using social or Companion endpoints",()=>{
  const setup={astraAccount:true,cloud:true,offline:true};
  const rows=readinessRows(new Sensors(null),setup,{fps:80,cloud:{ms:83,saved:false}},1000);
  assert.deepEqual(rows.map(([key])=>key),["Trainer","Bluetooth","Cloud setup","Graphics"]);
  assert.equal(rows[2][1],"83 ms");
  assert.equal(rows[2][3],false);
  assert.equal(readinessRows(new Sensors(null),setup,{fps:80},1000)[2][3],true);
});

test("Private road backup preserves projected geometry and course identity without origin, labels or account leakage",async t=>{
  const track=await projectCourse([[1,1,12],[1.01,1.01,18]],"Synthetic secret");
  track.surface="Gravel";
  const road=roadCopy(track);
  assert.deepEqual(Object.keys(road).sort(),["flat","line","surface"]);
  assert.deepEqual(road.line,track.line);
  assert.equal((await restoreRoad(road)).code,track.code);
  assert.throws(()=>roadCopy({...track,earth:{}}));
  assert.throws(()=>roadCopy({...track,line:[[1,2,3],[2,3,4]]}));
  const remote={revision:1,road};
  const send=t.mock.method(globalThis,"fetch",async (path,opts)=>{
    assert.equal(path,"/api/fitness/astra-road");
    assert.equal(opts.headers["X-Inflite-Route-Owner"],"rider");
    if(!opts.body)return Response.json(remote);
    const value=JSON.parse(opts.body);
    assert.deepEqual(value.road,road);
    return Response.json(remote,{status:value.revision===0?200:409});
  });
  const write={revision:0,road:track};
  await assert.rejects(roadRequest("rider",write,{astraAccount:true}),/unavailable/);
  const standalone={astraAccount:true,accountRoad:async value=>{
    assert.deepEqual(value,{revision:0,road});return remote;
  }};
  assert.deepEqual(await roadRequest("rider",write,standalone),remote);
  assert.equal(send.mock.callCount(),0);
  assert.deepEqual(await roadRequest("rider",write),remote);
  assert.deepEqual(await roadRequest("rider"),remote);
  await assert.rejects(roadRequest("rider",{...write,revision:1}),{status:409});
});
