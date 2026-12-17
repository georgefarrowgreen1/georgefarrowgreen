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

test("An unconfirmed pause cancels a queued resume and stops renewing control",async t=>{
  const {trainer,hold,writes,alerts,reply}=await bike(t);
  t.mock.timers.enable({apis:["setTimeout"]});
  for(const result of [4,5,null]){
    await trainer.begin();
    await trainer.set("erg",220);
    hold.add(8);
    trainer.stop(true);
    await Promise.resolve();
    assert.deepEqual(writes.at(-1),[8,2]);
    const count=writes.length;
    const resume=trainer.begin({reading:()=>performance.now()});
    if(result===null)t.mock.timers.tick(4000);
    else reply(8,result);
    await resume;
    reply(8); // A late pause confirmation cannot restart a ride either.
    await trainer.set("erg",300);
    assert.equal(writes.length,count);
    assert.equal(trainer.owned,false);
    assert(!trainer.active&&!trainer.starting&&!trainer.pending);
    assert.match(alerts.pop(),/manually/);
  }
  // A fresh, explicit request can still resume normally.
  await trainer.begin();
  assert.deepEqual(writes.slice(-2),[[0],[7]]);
  assert(trainer.active);
  assert.deepEqual(alerts,[]);
});

test("A rejected stop cannot start a spin-down waiting behind it",async t=>{
  const {trainer,hold,writes,alerts,reply}=await bike(t,{spin:true}),reports=[];
  await trainer.begin();
  hold.add(8);
  trainer.stop();
  await Promise.resolve();
  trainer.calibrate((text,done)=>{if(done)reports.push(text);});
  reply(8,4);
  await trainer.queue;
  assert.deepEqual(writes,[[0],[7],[8,1]]);
  assert.equal(trainer.calibrating,false);
  assert.equal(reports.length,1);
  assert.deepEqual(reports,alerts);
});

test("A queued resume honours a confirmed pause, revocation or dropped connection",async t=>{
  const {trainer,hold,writes,alerts,reply,status}=await bike(t);
  await trainer.begin();
  hold.add(8);
  const resume=async()=>{
    trainer.stop(true);
    await Promise.resolve();
    trainer.begin();
  };
  await resume();
  status(2,2);reply(8);
  await trainer.queue;
  assert.deepEqual(writes.slice(-3),[[8,2],[0],[7]]);
  assert(trainer.active);
  assert.deepEqual(alerts,[]);
  await resume();
  status(255);reply(8);
  await trainer.queue;
  assert.equal(alerts.length,1);
  assert.match(alerts[0],/control lost/i);
  assert(!trainer.active);
  await trainer.begin();
  await resume();
  window.astraPeripheral({id:"test-trainer"});
  await trainer.queue;
  assert.equal(alerts.length,2);
  assert.match(alerts[1],/disconnected/i);
  assert(!trainer.active);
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

test("Crest preview eases a climb without applying a future climb or descent",()=>{
  const held={time:0,grade:6,rolling:45};
  const road={grade:.06,strength:100};
  const approach=terrainLoad(held,500,{...road,ahead:-.08});
  assert(approach.grade>5.1&&approach.grade<6);
  const crest=terrainLoad(approach,1000,{...road,ahead:-.08});
  assert(crest.grade>4.8&&crest.grade<approach.grade);
  assert.equal(terrainLoad(held,500,{...road,ahead:.15}).grade,6);
  const flat={...held,grade:0};
  for(const ahead of [-.2,.2,NaN])assert.equal(terrainLoad(flat,500,{grade:0,ahead}).grade,0);
  let last=crest;
  for(let i=1;i<=80;i++){
    const sign=i<30?-1:1;
    const next=terrainLoad(last,1000+i*500,{grade:sign*.4,ahead:-sign*.4,gear:sign>0?12:1,strength:100});
    assert(next.grade-last.grade<=.600001&&last.grade-next.grade<=.900001);
    assert(next.grade>=-8&&next.grade<=10);
    if(i===29)assert.equal(next.grade,-8);
    last=next;
  }
  // Scaling to flat also silences the crest hint, without losing gears.
  assert.equal(terrainLoad(flat,500,{grade:.2,ahead:-.12,strength:0}).grade,0);
  assert(terrainLoad(flat,500,{grade:.2,ahead:-.12,strength:0,gear:7}).grade>0);
});

test("Road feel follows the same rough patches in either direction and stops changing at rest",()=>{
  for(const [surface,base] of [["Asphalt",45],["Timber",60],["Gravel",100],["Cobbles",110]]){
    const seen=new Set();
    for(let position=0;position<140;position+=5){
      const at=(texture,dt=1)=>terrainLoad({time:0,grade:0,rolling:base},dt*1000,
        {surface,grade:0,position,texture}).rolling;
      const full=at(1);
      assert.equal(at(0),base);
      assert(Math.abs(at(.5)-(base+full)/2)<1e-9);
      assert.equal(at(1,8),full);
      assert(full>=45&&full<=110);
      seen.add(Math.round(full));
    }
    if(surface==="Asphalt")assert.equal(seen.size,1);
    else assert(seen.size>5);
  }
});

test("FTMS feedback stays in terrain mode and drops queued changes on release",async t=>{
  const {trainer,writes,hold,reply}=await bike(t);
  const road={surface:"Cobbles",grade:.15,ahead:.1,position:6,texture:1};
  await trainer.begin();
  await trainer.set("erg",180);
  await trainer.follow(road,0);
  assert.deepEqual(writes,[[0],[7],[5,180,0]]);
  await trainer.stop(true);
  await trainer.begin();
  await trainer.follow(road,1000);
  assert.deepEqual(writes.at(-1),[17,0,0,0,0,45,34]);
  const count=writes.length;
  await trainer.set("erg",200);
  await trainer.follow(road,1100);
  assert.equal(writes.length,count);
  hold.add(17);
  const delayed=trainer.follow(road,1500);
  await Promise.resolve();
  assert.deepEqual(writes.at(-1),[17,0,0,60,0,55,34]);
  trainer.follow(road,2000);
  const stop=trainer.stop();
  reply(17);
  await delayed;await stop;
  assert.equal(trainer.terrain,null);
  assert.equal(trainer.target,null);
  assert.deepEqual(writes.slice(count),[[17,0,0,60,0,55,34],[8,1]]);
});

test("A brief dropout gates ERG writes and a fresh zero eases back to the current interval",async t=>{
  const {trainer,writes,sensors,emit}=await bike(t);
  let now=0;
  t.mock.method(performance,"now",()=>now);
  const reading=()=>sensors.devices.get("trainer").received;
  await trainer.begin({reading});
  await trainer.set("erg",280);
  assert.deepEqual(writes,[[0],[7]],"No target until this trainer has supplied data");
  emit(0x2ad2,65,0,190,0);
  await trainer.set("erg",280);
  assert.equal(trainer.target,280);
  now=4000;
  emit(0x2ad2,1,2,158); // HR is insufficient
  await trainer.set("erg",540);
  assert(trainer.waiting);
  assert.equal(trainer.target,null);
  assert.equal(writes.length,3);
  now=4800;
  emit(0x2ad2,65,0,0,0);
  await trainer.set("erg",280);
  assert(!trainer.waiting);
  assert.equal(trainer.target,60);
  now+=500;
  await trainer.set("erg",200);
  assert.equal(trainer.target,70);
  now+=2000;
  await trainer.set("erg",200);
  assert.equal(trainer.target,90,"A late tick cannot catch up missed increases");
  now+=500;
  await trainer.set("erg",65);
  assert.equal(trainer.target,65,"A lower recovery interval applies immediately");
  assert.equal(trainer.ramp,null);
  assert.deepEqual(writes.map(c=>c[0]),[0,7,5,5,5,5,5]);
});

test("A command waiting for a previous reply cannot cross the stale deadline or auto-restart",async t=>{
  const {trainer,writes,hold,reply}=await bike(t);
  let now=0,last=0;
  t.mock.method(performance,"now",()=>now);
  const reading=()=>last;
  await trainer.begin({reading});
  hold.add(5);
  now=3700;
  const sending=trainer.set("erg",210);
  await Promise.resolve();
  await trainer.set("erg",450);
  now=4010;
  reply(5);await sending;
  assert.equal(writes.length,3);
  assert.equal(trainer.target,null);
  await trainer.stop();
  last=++now;
  await trainer.set("erg",380);
  assert.deepEqual(writes.at(-1),[8,1]);
  hold.clear();
  await trainer.begin({reading,recover:true});
  await trainer.set("erg",380);
  assert.equal(trainer.target,60);
});

test("A trainer returning between recorder ticks drops queued ERG and ignores the old acknowledgement",async t=>{
  const {trainer,writes,hold,reply,sensors,emit}=await bike(t);
  let now=0;
  t.mock.method(performance,"now",()=>now);
  await trainer.begin({reading:()=>sensors.devices.get("trainer").received});
  emit(0x2ad2,65,0,180,0);
  hold.add(5);
  now=3700;
  const sending=trainer.set("erg",210);
  await Promise.resolve();
  now=3950;
  trainer.set("erg",540);
  now=4010;
  emit(0x2ad2,65,0,0,0); // A valid zero arrives before the next 100 ms tick.
  now=4050;
  assert.equal(trainer.fresh(now),true);
  hold.clear();
  reply(5);
  await sending;
  assert.deepEqual(writes,[[0],[7],[5,210,0]],"The old 540 W target must not cross the data gap");
  assert.equal(trainer.target,null,"A late reply cannot restore the previous target");
  await trainer.set("erg",280);
  assert.equal(trainer.target,60);
  now+=500;
  await trainer.set("erg",280);
  assert.equal(trainer.target,70);
});

test("Terrain restarts on flat tarmac when a full timeout falls between trainer notifications",async t=>{
  const {trainer,sensors,emit,writes}=await bike(t);
  let now=0;
  t.mock.method(performance,"now",()=>now);
  await trainer.begin({reading:()=>sensors.devices.get("trainer").received});
  const road={grade:.16,strength:100,surface:"Gravel"};
  emit(0x2ad2,5,0,180,0);
  await trainer.follow(road,now);
  now=3999;
  emit(0x2ad2,5,0,180,0);
  await trainer.follow(road,now);
  assert.equal(trainer.target,1.2,"A sub-timeout gap preserves the ramp");
  now+=4000;
  emit(0x2ad2,5,0,180,0);
  await trainer.follow(road,now);
  assert.deepEqual(writes.at(-1),[17,0,0,0,0,45,34]);
});

test("A late trainer packet cannot erase the stop deadline before a delayed recorder tick",async t=>{
  const {trainer,sensors,emit,writes}=await bike(t);
  let now=0;
  t.mock.method(performance,"now",()=>now);
  const reading=()=>sensors.devices.get("trainer").received;
  const pedal=()=>emit(0x2ad2,65,0,180,0);
  await trainer.begin({reading});
  pedal();
  await trainer.set("erg",250);
  now=9999;
  pedal();
  await trainer.set("erg",250);
  assert.equal(trainer.target,60,"A gap shorter than the stop timeout can still recover");
  now+=9990;
  assert.equal(trainer.fresh(now),false);
  const count=writes.length;
  now+=10;
  pedal();
  now+=50;
  pedal(); // Repeated values on a live link must not clear a missed deadline.
  await trainer.set("erg",300);
  assert.equal(writes.length,count);
  assert.equal(trainer.fresh(now),false);
  assert.equal(trainer.dataExpired,true);
  await trainer.stop();
  assert.deepEqual(writes.at(-1),[8,1]);
  now+=15000;
  await trainer.begin({reading,recover:true});
  pedal();
  await trainer.set("erg",250);
  assert.equal(trainer.target,60,"A new session does not count the time paused");
});
