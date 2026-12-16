import test from "node:test";
import assert from "node:assert/strict";
import {Sensors,terrainLoad,fanDemand} from "../../../fitness/ride-recorder.js";
import {ridePad} from "../../../fitness/alpine-desktop.js";
import {attachBluetooth} from "../../astra-mac/Web/bluetooth.js";

// One FTMS peripheral, driven through the same characteristic events as Core Bluetooth.
async function bike(t,{spin=false,status=true}={}){
  const original=globalThis.window;
  globalThis.window={};
  const id="test-trainer",writes=[],notifications=[],alerts=[];
  const emit=(uuid,...bytes)=>window.astraPeripheral({id,uuid,bytes});
  const reply=(op,code=1)=>emit(0x2ad9,128,op,code,196,9,184,11);
  const hold=new Set();
  const sensors=new Sensors(attachBluetooth(async q=>{
    if(q.action==="pair")return {name:"Test trainer",id};
    if(q.action==="read"){
      if(q.uuid===0x2acc)return [0,0,0,0,8,spin?160:32,0,0];
      if(q.uuid===0x2ad8)return [30,0,232,3,1,0];
    }
    if(q.action==="notify"){
      if(!status&&q.uuid===0x2ada)throw Error("Status unavailable");
      notifications.push(q.uuid);
    }
    if(q.action==="write"){
      writes.push(q.bytes);
      if(!hold.has(q.bytes[0]))reply(q.bytes[0]);
    }
    return true;
  }));
  t.after(()=>{
    sensors.close();
    if(original===undefined)delete globalThis.window;else globalThis.window=original;
  });
  await sensors.pair("trainer",assert.fail,msg=>alerts.push(msg));
  const trainer=sensors.devices.get("trainer").control;
  assert(trainer);
  return {sensors,trainer,hold,writes,notifications,alerts,reply,emit,status:(...bytes)=>emit(0x2ada,...bytes)};
}

test("Following roads eases grade, responds to rolling resistance alone and resets when paused",async t=>{
  const {trainer,writes,hold,reply}=await bike(t);
  await trainer.begin();
  const slope={grade:.16,strength:100,gear:12,surface:"Cobbles"};
  await trainer.follow(slope,0);
  assert.deepEqual(writes.at(-1),[17,0,0,0,0,45,34]);
  hold.add(17);
  const pending=trainer.follow(slope,1000);
  await Promise.resolve();
  trainer.follow(slope,2000);
  trainer.follow(slope,3000);
  reply(17);hold.delete(17);await pending;
  assert.deepEqual(writes.at(-1),[17,0,0,120,0,65,34]);
  assert.equal(trainer.target,1.2);
  await trainer.follow(slope,3500);
  assert.equal(trainer.target,2.4,"late acknowledgements do not build up slope changes");
  await trainer.stop(true);await trainer.begin();
  const road={grade:0,gear:6,surface:"Gravel"};
  await trainer.follow(road,4000);
  assert.deepEqual(writes.at(-1),[17,0,0,0,0,45,34]);
  await trainer.follow(road,5000);
  assert.deepEqual(writes.at(-1),[17,0,0,0,0,65,34]);
  await trainer.follow({...road,surface:"Asphalt"},6000);
  assert.deepEqual(writes.at(-1),[17,0,0,0,0,45,34]);
  const count=writes.length;
  await trainer.follow({...road,surface:"Asphalt"},7000);
  assert.equal(writes.length,count);
});

test("Virtual shifting changes trainer load in both directions and respects limits",()=>{
  const effort=(grade,gear,strength)=>{
    let last;
    for(let i=0;i<16;i++)last=terrainLoad(last,i*1000,{grade,gear,strength});
    return last.grade;
  };
  assert.equal(effort(.05,6),2.5);
  assert.equal(effort(.05,6,0),0);
  for(const grade of [-.05,0,.05]){
    assert(effort(grade,1)<effort(grade,6));
    assert(effort(grade,12)>effort(grade,6));
  }
  assert.equal(effort(1,12,100),10);
  assert.equal(effort(-1,1,100),-8);
});

test("A gamepad requires neutral after activation, shifts once per press and steers independently",()=>{
  const lane=[],turns=[],gears=[];
  const sample=ridePad({steer:n=>lane.push(n),turn:n=>turns.push(n),shiftGear:n=>gears.push(n)});
  const pad=(button,x=0)=>({mapping:"standard",connected:true,index:1,axes:[x],
    buttons:Array.from({length:16},(_,i)=>({pressed:button===i}))});
  sample(pad(4),0);sample(pad(4),50);
  sample(pad(null,.1),100);
  sample(pad(5,.7),150);sample(pad(5,.8),200);sample(pad(5,.8),400);
  sample(pad(14),450);sample(pad(14),500);sample(pad(null),550);sample(pad(12),600);
  sample(null,650);sample(pad(4),700);
  assert.deepEqual(lane,[1,1]);assert.deepEqual(gears,[1]);assert.deepEqual(turns,[false,null]);
});

test("Fan demand is bounded, coarse and switches off when power readings are missing",()=>{
  assert.deepEqual([null,undefined,NaN,0,-1,5,130,260,2000].map(p=>fanDemand(p,260)),[0,0,0,0,0,20,40,80,100]);
});

test("Only valid trainer ride readings renew the data timeout, including zero and split FTMS reports",async t=>{
  const b=await bike(t),device=b.sensors.devices.get("trainer");
  let now=0;
  t.mock.method(performance,"now",()=>now);
  const report=(...bytes)=>b.emit(0x2ad2,...bytes);
  report(1,2,145); // More Data, heart rate only
  assert.equal(device.received,undefined);
  report(65,28,200,0,50,10,0,20,0); // power, MET, elapsed and remaining time
  assert.equal(device.received,0);
  assert.equal(b.sensors.metrics(now,2105).pwr,200);
  for(const packet of [
    [1,0], [33,0,40,0], [0,0,255,255], [5,0,255,255], [65,0,255,127],
    [0,28,16,14,50,10,0,20], // valid speed, missing the final time byte
    [65,0,200], [1,2,151]
  ]){
    now+=1500;
    report(...packet);
    assert.equal(device.received,0,"Stale trainer refreshed by "+packet);
  }
  assert.deepEqual(b.sensors.metrics(now,2105),{pwr:null,spd:null,cad:null,hr:151});
  for(const [key,packet] of [["spd",[0,0,0,0]],["cad",[5,0,0,0]],["pwr",[65,0,0,0]]]){
    now+=5000;
    report(...packet);
    assert.equal(device.received,now);
    assert.equal(b.sensors.metrics(now,2105)[key],0);
  }
});

test("A non-calibrating trainer reports physical stops without disconnecting its readings",async t=>{
  const b=await bike(t);
  assert(b.notifications.includes(0x2ada));
  assert(!b.trainer.spin);
  for(const signal of [[2,2],[2,1],[3],[1],[255]]){
    b.status(...signal);
    assert.equal(b.alerts.length,0,"no control during setup or ride-only mode");
    await b.trainer.begin();
    await b.trainer.set("terrain",4);
    for(const other of [[],[4],[7,20,0],[20,2]])b.status(...other);
    assert(b.trainer.active);
    const count=b.writes.length;
    b.status(...signal);b.status(...signal);
    assert.equal(b.trainer.active,false);
    assert.equal(b.trainer.owned,false);
    assert.equal(b.trainer.target,null);
    assert.equal(b.alerts.length,1);b.alerts.pop();
    b.status(4); // the trainer restarting cannot start an Astra ride
    b.trainer.set("erg",330);
    await b.trainer.queue;
    assert.equal(b.writes.length,count);
    b.emit(0x2ad2,68,0,16,14,180,0,215,0);
    assert.equal(b.sensors.metrics(performance.now(),2105).pwr,215);
  }
});

test("Revocation during a power change cancels queued targets and ignores late success",async t=>{
  const b=await bike(t);
  await b.trainer.begin();
  b.hold.add(5);
  b.trainer.set("erg",200);await Promise.resolve();
  b.trainer.set("erg",300);
  b.status(255);
  b.reply(5);
  await b.trainer.queue;
  assert.deepEqual(b.writes,[[0],[7],[5,200,0]]);
  assert.match(b.alerts[0],/control/i);
  assert.equal(b.trainer.target,null);
  b.hold.clear();
  await b.trainer.begin();await b.trainer.set("erg",150);
  assert.deepEqual(b.writes.slice(-3),[[0],[7],[5,150,0]]);
});

test("A stop while requesting control prevents a late grant from starting the trainer",async t=>{
  const b=await bike(t);
  b.hold.add(0);
  b.trainer.begin();await Promise.resolve();
  b.status(2,1);
  b.reply(0);
  await b.trainer.queue;
  assert.deepEqual(b.writes,[[0]]);
  assert.equal(b.alerts.length,1);
  assert(!b.trainer.active);
});

test("Control denied during a ride sends no further writes, even without status support",async t=>{
  const b=await bike(t,{status:false});
  await b.trainer.begin();
  b.hold.add(5);
  b.trainer.set("erg",130);await Promise.resolve();
  b.reply(5,5);
  await b.trainer.queue;await b.trainer.queue;
  assert.deepEqual(b.writes,[[0],[7],[5,130,0]]);
  assert.equal(b.alerts.length,1);
  assert(!b.trainer.active);
});

test("A pause echo cannot clear a rider's trainer selection or interfere with resume",async t=>{
  const b=await bike(t);
  await b.trainer.begin();
  b.hold.add(8);
  b.trainer.stop(true);await Promise.resolve();
  b.status(2,2);b.reply(8);await b.trainer.queue;
  b.status(2,2);
  await b.trainer.begin();
  assert(b.trainer.active);
  assert.deepEqual(b.alerts,[]);
  assert.deepEqual(b.writes,[[0],[7],[8,2],[0],[7]]);
});

test("A revoked spin-down ends once and ignores delayed success",async t=>{
  const b=await bike(t,{spin:true}),reports=[];
  b.trainer.calibrate((text,done)=>{if(done)reports.push(text);});
  await b.trainer.queue;
  b.status(255);b.status(20,2);
  await b.trainer.queue;
  assert.equal(reports.length,1);
  assert.match(reports[0],/control/i);
  assert(!b.trainer.calibrating);
  assert.deepEqual(b.writes,[[0],[19,1]]);
});

test("Control loss during a paused ride clears ownership without sending a second stop",async t=>{
  const b=await bike(t);
  await b.trainer.begin();
  await b.trainer.stop(true);
  assert(b.trainer.owned);
  b.status(255);b.status(255);
  await b.trainer.queue;
  assert.equal(b.trainer.owned,false);
  assert.equal(b.alerts.length,1);
  assert.deepEqual(b.writes,[[0],[7],[8,2]]);
});
