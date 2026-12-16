import test from "node:test";
import assert from "node:assert/strict";
import {decodeSensor,Sensors,trainerCommand} from "../../../fitness/ride-recorder.js";
import {advance,riderPhysics,spawn} from "../../../fitness/alpine-course.js";

const view=(...bytes)=>new DataView(Uint8Array.from(bytes).buffer);
const word=n=>[n&255,n>>8&255];

test("Trainer and meter handoffs deliver the same work through short or delayed Astra ticks",()=>{
  const packets=[
    [0,"trainer",240],[80,"power",300],[3500,"trainer",200],
    [4025,"trainer",240],[4190,"power",340]
  ];
  const ride=ticks=>{
    const sensors=new Sensors(),state=spawn("lake"),body=riderPhysics(73,178,"hoods",8,{ftp:250});
    for(const role of ["power","trainer"])sensors.devices.set(role,{values:{}});
    let start=0,index=0;
    for(const end of ticks){
      while(index<packets.length&&packets[index][0]<=end){
        const [at,role,watts]=packets[index++];
        sensors.read(sensors.devices.get(role),role,view(role==="power"?0:65,0,...word(watts)),at);
      }
      const {watts,age}=sensors.powerWindow(start,end);
      if(end===100)assert.equal(watts,252,"The trainer covers the first 80 ms");
      if(end===4100){
        assert.equal(watts,288,"The meter expires 80 ms into this tick");
        assert.equal(age,.075,"Freshness follows the source live at the end");
      }
      if(start===4100&&end===4200)assert.equal(watts,250,"The meter returns with 10 ms to go");
      advance(state,(end-start)/1000,{pwr:watts},body);
      start=end;
    }
    return state.joules;
  };
  const expected=.08*240+4*300+.11*240+.01*340;
  for(const ticks of [Array.from({length:42},(_,i)=>(i+1)*100),[80,4080,4190,4200],[4200]])
    assert.ok(Math.abs(ride(ticks)-expected)<1e-8);
});

test("A long standstill cannot displace fresh trainer speed and cadence on the first turn back",()=>{
  for(const role of ["cadence","power"]){
    const sensors=new Sensors(),item={values:{}},trainer={values:{}};
    sensors.devices.set(role,item);
    sensors.devices.set("trainer",trainer);
    const cps=role==="power";
    const report=(t,turns,seconds)=>sensors.read(item,role,view(...(cps?[48,0,150,0]:[3]),
      ...word(turns),0,0,...word(seconds*(cps?2048:1024)),...word(turns),...word(seconds*1024)),t);
    report(0,5,0);
    for(let t=1000;t<=31000;t+=1000)report(t,6,1);
    sensors.read(trainer,"trainer",view(4,0,16,14,180,0),31990);
    report(32000,7,32);
    assert.deepEqual(sensors.metrics(32000,2100),{hr:null,spd:10,cad:90,pwr:cps?150:null});
    report(32500,8,32.5);
    assert.deepEqual(sensors.metrics(32500,2100),{hr:null,spd:4.2,cad:120,pwr:cps?150:null});
  }
});

test("Two consistent slow turns establish a rate even when each takes a whole freshness window",()=>{
  for(const period of [4,5]){
    const sensors=new Sensors(),item={values:{}};
    sensors.devices.set("cadence",item);
    for(let s=0;s<=period*2;s++){
      const turns=Math.floor(s/period),clock=word(turns*period*1024);
      sensors.read(item,"cadence",view(3,...word(turns),0,0,...clock,...word(turns),...clock),s*1000);
      if(s===period)assert.equal(sensors.metrics(s*1000,2100).cad,null,"An isolated turn needs confirmation");
    }
    const {cad,spd}=sensors.metrics(period*2000,2100);
    assert.equal(cad,60/period);
    assert.ok(Math.abs(spd-2.1/period)<1e-9);
  }
});

test("A partial power-meter report cannot displace live FTMS power in Astra physics",()=>{
  const sensors=new Sensors(),meter={values:{}},trainer={values:{}};
  sensors.devices.set("trainer",trainer);
  sensors.devices.set("power",meter);
  sensors.read(trainer,"trainer",view(65,0,200,0),0);
  // Power first, then optional balance, torque, extreme force or torque,
  // extreme angles, dead spot angles and accumulated energy.
  for(const [flag,count] of [[1,1],[4,2],[64,4],[128,4],[256,3],[512,2],[1024,2],[2048,2]]){
    const full=[...word(flag),...word(2000),...Array(count).fill(0)];
    assert.deepEqual(decodeSensor("power",view(...full)),{pwr:2000});
    sensors.read(meter,"power",view(...full.slice(0,-1)),250);
    assert.equal(meter.received,undefined,"Incomplete flag "+flag);
  }
  const state=spawn("lake"),body=riderPhysics(73,178,"hoods",8,{ftp:250});
  advance(state,.5,sensors.metrics(500,2100),body);
  assert.equal(state.joules,100);
  sensors.read(meter,"power",view(0,0,0,0),600);
  advance(state,.5,sensors.metrics(750,2100),body);
  assert.equal(state.joules,100,"Real coasting power still takes precedence");
});

test("Stale CSC wheel and crank readings rebase before taking over from a trainer",()=>{
  const sensors=new Sensors(),csc={values:{}},trainer={values:{}};
  sensors.devices.set("cadence",csc);
  sensors.devices.set("trainer",trainer);
  const report=(now,turns,clock)=>sensors.read(csc,"cadence",
    view(3,...word(turns),0,0,...word(clock),...word(turns),...word(clock)),now);
  report(0,1,64512);
  report(1000,2,0);
  assert.equal(sensors.metrics(1000,2100).cad,60,"Ordinary event time rollover");
  sensors.read(trainer,"trainer",view(4,0,16,14,180,0),5980);
  report(6000,7,5120);
  const recovered=sensors.metrics(6000,2100);
  assert.equal(recovered.cad,90);
  assert.equal(recovered.spd,10);
  report(6500,8,5632);
  assert.equal(sensors.metrics(6500,2100).cad,120);
  assert.equal(sensors.metrics(6500,2100).spd,4.2);
});

test("Repeated stationary events cannot alias a full CPS timer wrap into phantom speed",()=>{
  const sensors=new Sensors(),meter={values:{}};
  sensors.devices.set("power",meter);
  const report=(now,turns,clock)=>sensors.read(meter,"power",
    view(48,0,0,0,...word(turns),0,0,...word(2*clock),...word(turns),...word(clock)),now);
  for(let i=0;i<65;i++)report(i*1000,12,0);
  report(65000,13,1024);
  assert.deepEqual(sensors.metrics(65000,2100),{hr:null,spd:null,cad:null,pwr:0});
  report(66000,14,2048);
  assert.deepEqual(sensors.metrics(66000,2100),{hr:null,spd:2.1,cad:60,pwr:0});
});

test("Signed FTMS ranges expose only nonnegative, supported ERG steps up to 2000 W",async t=>{
  const device=new EventTarget();
  device.gatt={connected:true,disconnect(){},async connect(){return this;},async getPrimaryService(){return this;},
    async getCharacteristic(uuid){
      const ch=new EventTarget();
      ch.startNotifications=async()=>{};
      ch.readValue=async()=>uuid===0x2acc?view(0,0,0,0,8,0,0,0):view(...word(-12),...word(2500),...word(5));
      return ch;
    }};
  const sensors=new Sensors({requestDevice:async()=>device});
  t.after(()=>sensors.close());
  await sensors.pair("trainer",assert.fail,assert.fail);
  const range=sensors.devices.get("trainer").control?.ranges.erg;
  assert.deepEqual(range,{min:3,max:1998,step:5});
  assert.equal(trainerCommand("erg",0,range).target,3);
  assert.equal(trainerCommand("erg",2000,range).target,1998);
});

test("Unchanged 1 Hz crank counters yield to real trainer zero, then resume independently",()=>{
  for(const kind of ["cadence","power"]){
    const sensors=new Sensors(),item={values:{}},trainer={values:{}};
    sensors.devices.set(kind,item);
    sensors.devices.set("trainer",trainer);
    const crank=(now,turns,clock)=>sensors.read(item,kind,
      view(...(kind==="power"?[32,0,55,0]:[2]),...word(turns),...word(clock)),now);
    crank(0,6,0);
    crank(1000,7,1024);
    crank(2000,7,1024);
    assert.equal(sensors.metrics(2000,2100).cad,60,"One repeated record is not enough");
    crank(3000,7,1024);
    assert.equal(sensors.metrics(3000,2100).cad,null,"Never save an inferred zero");
    sensors.read(trainer,"trainer",view(5,0,0,0),3000);
    assert.equal(sensors.metrics(3000,2100).cad,0);
    crank(4000,8,4096);
    assert.equal(sensors.metrics(4000,2100).cad,20);
    crank(5000,8,4096);
    crank(6000,8,4096);
    assert.equal(sensors.metrics(6000,2100).cad,20,"Preserve a slow real cadence");
    if(kind==="power")assert.equal(sensors.metrics(6000,2100).pwr,55);
  }
});
