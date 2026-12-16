import test from "node:test";
import assert from "node:assert/strict";
import {liveGroup} from "../../../fitness/alpine.js";
import {spawn,forecast,packetRiders,roadGap,riderTimeline,travel} from "../../../fitness/alpine-course.js";
import {wheelLines} from "../../../fitness/astra-club.js";
import {raceProgress} from "../../../fitness/astra-racing.js";
import {Sensors} from "../../../fitness/ride-recorder.js";
import {rideWorld} from "../../../functions/_fit-social.js";
import {fixture} from "./fixtures/fitness-social.mjs";

test("a live pulse describes the recorded position and its bounded age without advancing the ride",async t=>{
  const old=globalThis.document;
  globalThis.document={hidden:false};
  t.after(()=>old===undefined?delete globalThis.document:globalThis.document=old);
  let now=1000,next,delay;
  const sent=[],st={...spawn("lake"),lane:1,speed:12,s:105,progress:169,metres:169.5};
  const before=structuredClone(st);
  t.mock.method(performance,"now",()=>now);
  t.mock.method(globalThis,"setTimeout",(callback,ms)=>{next=callback;delay=ms;});
  t.mock.method(globalThis,"fetch",async(url,init)=>{
    sent.push(JSON.parse(init.body));now+=300;
    return {ok:true,json:async()=>({session:"fixture",now:now-150,riders:[]})};
  });
  const started=Promise.withResolvers();
  const group=liveGroup("fixture",()=>true,()=>st,started.resolve,{sampledAt:()=>1000,room:"test"});
  await started.promise;
  assert.equal(delay,1300);
  now+=delay;
  await next();
  assert.equal(sent[0].sampleMs,0);
  assert.equal(sent[1].sampleMs,750);
  assert.equal(sent[1].s,105);
  assert.equal(sent[1].progress,169);
  assert.deepEqual(st,before);
  group.close();
});

test("a four metre wheel survives independent recorder phases, display rates and delayed replies",()=>{
  const rider={...spawn("lake"),s:900,lane:1,speed:12};
  for(const hz of [30,60,90,120])for(const rtt of [0,100,300])for(const phase of [0,125,250,375,499]){
    const age=phase+rtt/2;
    const lead={...rider,id:"def",name:"Maya",s:904-.012*age,sampleMs:age,updated:100000};
    const rows=packetRiders([lead],[],100000,rtt/2,rtt);
    const snapshot=structuredClone(rows),all=riderTimeline(rows);
    for(let frame=0;frame<=3.2*hz;frame++){
      const now=rtt/2+1000*frame/hz;
      const me=travel({...rider},now*.012);
      const [choice]=wheelLines(me,all(now),now,lead.id);
      assert.ok(choice&&Math.abs(choice.gap-4)<1e-6);
    }
    assert.deepEqual(rows,snapshot);
    const duplicate=packetRiders([lead],rows,103000,3160,320);
    assert.equal(duplicate[0].received,rows[0].received);
    assert.equal(forecast(duplicate[0],5000).speed,0);
    assert.equal(all(12000).length,0);
    if(phase===250&&rtt===300){
      const legacy=forecast({...rows[0],sampleMs:undefined},0);
      assert.ok(roadGap(rider,legacy)<0,"an uncompensated rider would appear behind");
    }
  }
});

test("relative age is validated and never updates stored distance or enters a presence list",async t=>{
  const {env,run,sql}=await fixture();t.after(()=>sql.close());
  const a="maya-internal",b="alex-internal";
  for(const id of [a,b])await run(id,"enable");
  const A=(await run(a)).me.id,B=(await run(b)).me.id;
  for(const [src,dst,id,who] of [[a,b,B,A],[b,a,A,B]]){
    await run(src,"follow",{id});await run(dst,"approve",{id:who});
  }
  const pos={op:"join",edge:0,s:1000,dir:1,speed:12,pick:0};
  for(const sampleMs of [-1,751,2.5,"50",Date.now()]){
    await assert.rejects(rideWorld(env,a,{...pos,sampleMs}),{status:400});
  }
  await rideWorld(env,a,{...pos,sampleMs:487});
  const [peer]=(await rideWorld(env,b,pos)).riders;
  assert.equal(peer.s,1000);
  assert.equal(peer.sampleMs,487);
  assert.equal("sampleMs" in (await rideWorld(env,b,{op:"list"})).riders[0],false);
});

test("time-weighted trainer work preserves short surges, source priority and real zeros",()=>{
  const sensors=new Sensors(),trainer={values:{}},meter={values:{}};
  sensors.devices.set("trainer",trainer);
  sensors.devices.set("power",meter);
  const view=(...bytes)=>new DataView(Uint8Array.from(bytes).buffer);
  const send=(t,w)=>sensors.read(trainer,"trainer",view(65,0,w&255,w>>8),t);
  send(0,200);send(125,1000);send(375,200);
  assert.deepEqual(sensors.powerWindow(0,500),{watts:600,age:.125});
  assert.equal(sensors.metrics(500,2100).pwr,200);
  send(750,0);send(600,800);
  assert.equal(sensors.powerWindow(500,1000).watts,100);
  assert.equal(sensors.powerWindow(1000,1500).watts,0);
  sensors.read(meter,"power",view(0,0,0,0),1500);send(1500,900);
  assert.equal(sensors.powerWindow(1500,2000).watts,0);
  send(5000,300);
  // The measured zero holds up to the expiry boundary. The trainer
  // becomes the live reading there, without backdating its watts.
  assert.deepEqual(sensors.powerWindow(5000,5500),{watts:0,age:.5});
  assert.equal(sensors.metrics(5500,2100).pwr,300);
  assert.equal(sensors.powerWindow(5500,6000).watts,300);
  assert.equal(sensors.powerWindow(8600,9100),null);
  for(let t=10000;t<11000;t++)send(t,240);
  assert.ok(trainer.powerSamples.length<=128);
});

test("series classification ages from the last power notification, including measured zero",()=>{
  const race={series:true},st={metres:56,raceGoal:1000,seconds:10,raceSensor:true};
  for(let t=10;t<=20.5;t+=.5){
    st.seconds=t;
    raceProgress(st,race,false,t<14?{pwr:0}:{},t-10);
    assert.equal(st.raceSensor,t<=20);
  }
  assert.equal(st.lastRacePower,10);
});
