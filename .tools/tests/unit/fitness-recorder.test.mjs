import test from "node:test";
import assert from "node:assert/strict";
import { decodeSensor, revRate, Sensors, Trainer, trainerCommand, intervalAt, quickIntervals,
  newRide, appendSample, markLap, asActivity, gpsStep } from "../../../fitness/ride-recorder.js";
import { flatten } from "../../../fitness/workouts.js";
import { fitFromActivity, activityFromFit } from "../../../fitness/formats.js";
import { summarise } from "../../../fitness/load.js";
const view=(...bytes)=>new DataView(Uint8Array.from(bytes).buffer);

test("heart rate, cycling power and CSC respect flags and rollover",()=>{
  assert.deepEqual(decodeSensor("heart",view(6,154)),{hr:154});
  assert.deepEqual(decodeSensor("heart",view(1,46,1)),{hr:302});
  assert.deepEqual(decodeSensor("heart",view(4,150)),{});
  assert.equal(decodeSensor("heart",view(1,3)),null);
  assert.deepEqual(decodeSensor("power",view(53,0,20,1,50,1,0,5,0,0,0,0,2,27,0,2,0)),
    {pwr:276,wheel:[5,512,2048],crank:[27,2,1024]});
  assert.deepEqual(decodeSensor("cadence",view(3,1,0,0,0,0,3,8,0,0,1)),
    {wheel:[1,768,1024],crank:[8,256,1024]});
  assert.equal(revRate([65535,65000,1024],[0,488,1024]),1);
  assert.equal(revRate([4294967295,65000,2048],[1,488,2048],true),4);
  assert.equal(revRate([1,10,1024],[2,10,1024]),null);
});

test("FTMS skips optional averages, distance and energy. Truncated data is ignored",()=>{
  const packet=[254,3,16,14,0,0,170,0,0,0,10,0,0,35,0,250,0,10,0,0,0,0,0,0,152];
  assert.deepEqual(decodeSensor("trainer",view(...packet)),{spd:10,cad:85,resistance:3.5,pwr:250,hr:152});
  assert.equal(decodeSensor("trainer",view(...packet.slice(0,-1))),null);
  assert.deepEqual(decodeSensor("trainer",view(65,0,255,255)),{pwr:0});
});

test("fresh external readings take priority and expire independently",()=>{
  const set=new Sensors(), power={values:{}}, bike={values:{}}, hr={values:{}};
  set.devices.set("trainer",bike);set.devices.set("power",power);set.devices.set("heart",hr);
  set.read(power,"power",view(0,0,216,0),0);
  set.read(hr,"heart",view(0,135),0);
  set.read(bike,"trainer",view(68,2,16,14,180,0,210,0,144),2000);
  assert.deepEqual(set.metrics(2500,2100),{cad:90,pwr:216,hr:135,spd:10});
  assert.deepEqual(set.metrics(4300,2100),{cad:90,pwr:210,hr:144,spd:10});
  assert.deepEqual(set.metrics(7100,2100),{cad:null,pwr:null,hr:null,spd:null});
});

const ranges={erg:{min:30,max:800,step:5},level:{min:-50,max:100,step:5}};
class Point extends EventTarget {
  writes=[];
  busy=false;
  async writeValueWithResponse(data) {
    assert.equal(this.busy,false);
    this.busy=true;
    this.writes.push([...data]);
    setTimeout(()=>{
      this.busy=false;
      this.value=view(128,data[0],this.reject===data[0]?5:1);
      this.dispatchEvent(new Event("characteristicvaluechanged"));
    },2);
  }
}
test("FTMS requests control, serialises commands, rounds targets, pauses and stops",async()=>{
  const point=new Point(),errors=[];
  const t=new Trainer(point,ranges,e=>errors.push(e));
  assert.deepEqual([...trainerCommand("level",-1.1,ranges.level).bytes],[4,246,255]);
  assert.equal(trainerCommand("erg",900,ranges.erg).target,800);
  t.set("erg",100);assert.deepEqual(point.writes,[]);
  await t.begin();
  t.set("erg",110);
  t.set("erg",151);t.set("erg",302);
  await t.queue;
  assert.equal(t.target,300);
  await t.set("erg",300);
  await t.stop(true);
  await t.begin();await t.set("level",5.8);await t.stop();
  assert.deepEqual(point.writes,[[0],[7],[5,44,1],[8,2],[0],[7],[4,60,0],[8,1]]);
  assert.deepEqual(errors,[]);
  t.disconnect();
});
test("refused control never starts a trainer or sends a target",async()=>{
  const point=new Point(), errors=[];
  point.reject=0;
  const t=new Trainer(point,ranges,e=>errors.push(e));
  await t.begin();t.set("erg",110);
  assert.deepEqual(point.writes,[[0]]);
  assert.match(errors[0],/another app/);
  assert(!t.active);
  t.disconnect();
});
test("an aborted procedure cannot queue a new target after disconnection",async()=>{
  const point=new Point(), t=new Trainer(point,ranges,()=>{});
  await t.begin();
  t.set("erg",120);await Promise.resolve();
  t.set("erg",150);t.disconnect();await t.queue;
  assert.deepEqual(point.writes,[[0],[7],[5,120,0]]);
  assert(!t.active);
});
test("repeats, ramp interpolation, scaling and exact interval boundaries",()=>{
  const steps=flatten({steps:[{repeat:2,steps:[{secs:30,from:.5,to:1},{secs:15,from:.5}]}]});
  assert.equal(intervalAt(steps,15,240).watts,180);
  assert.equal(intervalAt(steps,30,240).watts,120);
  assert.equal(intervalAt(steps,45,240,110).watts,132);
  assert.equal(intervalAt(steps,45,240).index,2);
  assert.equal(intervalAt(steps,90,240),null);
});
test("custom intervals alternate target and recovery until complete",()=>{
  const steps=quickIntervals({count:2,work:60,recovery:90,intensity:105,easy:50});
  assert.equal(intervalAt(steps,59,200).watts,210);
  assert.equal(intervalAt(steps,60,200).watts,100);
  assert.equal(intervalAt(steps,150,200).name,"Work · 2/2");
  assert.equal(intervalAt(steps,300,200),null);
});
test("GPS rejects teleports, low accuracy, duplicate timestamps and stationary drift",()=>{
  const position=(latitude,timestamp,speed=null,accuracy=4)=>({timestamp,coords:{latitude,longitude:1,speed,accuracy}});
  const {fix}=gpsStep(null,position(52,0));
  assert.equal(gpsStep(fix,position(53,1000)),null);
  assert.equal(gpsStep(fix,position(52,0)),null);
  assert.equal(gpsStep(fix,position(52,1000,0,100)),null);
  assert.equal(gpsStep(fix,position(52.00001,1000)).distance,0);
  assert.equal(gpsStep(fix,position(52.0001,1000,0)).distance,0);
  assert.equal(gpsStep(fix,position(52.01,20000)).distance,0);
  assert.equal(Math.round(gpsStep(fix,position(52.0001,1000)).distance),11);
});
test("indoor sensors and outdoor GPS survive a FIT roundtrip with laps",()=>{
  for(const indoor of [true,false]) {
    const ride=newRide(indoor,1765724280000);
    for(let t=0;t<=120;t++){
      ride.distance=t*10;
      appendSample(ride,t,{pwr:254,hr:145,spd:10,cad:88,...(indoor?{}:{lat:52+t/10000,lon:1,ele:50})});
      if(t===60)markLap(ride);
    }
    const activity=asActivity(ride,"Test");
    const [read]=activityFromFit(fitFromActivity(activity,summarise(activity)),"ride.fit");
    assert.equal(read.indoor,indoor);
    assert.equal(read.s.pwr[60],254);
    assert.equal(read.s.hr[75],145);
    assert.equal(read.s.cad[21],88);
    assert.deepEqual(read.laps.map(l=>l.secs),[60,60]);
    assert.equal(read.s.dist.at(-1),1200);
    assert.equal(!!read.s.lat,!indoor);
    assert.equal(ride.laps.length,1);
  }
});
test("laps add up to the ride when Lap is pressed in its last second",()=>{
  const ride=newRide(true,1765724280000);
  for(let t=0;t<=60;t++){ride.distance=t*10;appendSample(ride,t,{pwr:200,spd:10});}
  markLap(ride);
  // Ride on to 60.8 s and pause: no new sample, the last one takes the distance.
  ride.distance=608;ride.s.dist[60]=608;
  const a=asActivity(ride,"Test");
  assert.deepEqual(a.laps,[{start:0,secs:60,dist:608}]);
  assert.deepEqual(ride.laps,[{start:0,secs:60,dist:600}],"the recording itself is left alone");
  const [read]=activityFromFit(fitFromActivity(a,summarise(a)),"ride.fit");
  assert.equal(read.laps.reduce((n,l)=>n+l.dist,0),read.s.dist.at(-1));
  // A lap that ends earlier keeps its distance, and the rest is the final lap's.
  appendSample(ride,61,{pwr:200,spd:10});
  ride.distance=625;appendSample(ride,62,{pwr:200,spd:10});
  assert.deepEqual(asActivity(ride,"Test").laps,[{start:0,secs:60,dist:600},{start:60,secs:2,dist:25}]);
});
test("a timer-only ride has no invented sensor, GPS or distance values",()=>{
  const ride=newRide(true,1765724280000);
  appendSample(ride,0,{});
  assert.throws(()=>asActivity(ride,""),/one second/);
  for(let n=1;n<=90;n++)appendSample(ride,n,{});
  const a=asActivity(ride,""), sum=summarise(a);
  assert.equal(sum.moving,90);
  assert.equal(sum.dist,0);
  assert.equal(a.s.hr,null);
  assert.equal(a.s.pwr,null);
  assert.equal(a.s.lat,null);
  assert.equal(activityFromFit(fitFromActivity(a,sum),"ride.fit")[0].s.t.at(-1),90);
});

test("live ride insights name intervals, easy spells, averages and heart zones",async()=>{
  const {stepInsight,averagePower,heartAt,heartZone}=await import("../../../fitness/ride-recorder.js");
  const steps=quickIntervals({count:5,work:240,recovery:120,intensity:102,easy:50});
  assert.deepEqual([stepInsight(steps,2,240).title,stepInsight(steps,2,240).text],["Interval 2 of 5","4:00 at 245 W"]);
  assert.deepEqual([stepInsight(steps,1,240).title,stepInsight(steps,1,240).text],["Two minutes easy","Spin at 120 W · next 4:00 at 245 W"]);
  assert.equal(stepInsight(steps,9,240).text,"Spin at 120 W");
  assert.equal(stepInsight(steps,0,null).text,"4:00 at 102%");
  assert.equal(stepInsight([{kind:"warmup",secs:600,from:.5,to:.75}],0,250).text,"10:00 at 125–188 W");
  assert.equal(stepInsight(steps,10,240),null);
  const s={t:[0,1,2,3,4],pwr:[100,null,200,300,400]};
  assert.equal(averagePower(s,1,4),250);
  assert.equal(averagePower(s,0),250);
  assert.equal(averagePower({t:[0],pwr:[null]},0),null);
  assert.equal(heartAt(.5),0);assert.equal(heartAt(1.2),1);assert.equal(heartAt(.94),.62);
  assert.equal(heartZone(.85)[0],"Z2 aerobic");assert.equal(heartZone(NaN),null);
});
