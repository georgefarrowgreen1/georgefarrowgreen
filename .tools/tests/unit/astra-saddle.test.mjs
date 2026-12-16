import test from "node:test";
import assert from "node:assert/strict";
import { advance, pedalStroke, riderPhysics, riderPose, spawn } from "../../../fitness/alpine-course.js";
import { appendSample, asActivity, decodeSensor, newRide, trainerCommand } from "../../../fitness/ride-recorder.js";
import { activityFromFit, fitFromActivity } from "../../../fitness/formats.js";

const seat=()=>({angle:0,rpm:88,stand:0,tuck:0,spin:0});
const body=riderPhysics(73,178,"hoods",8,{ftp:250});
const ride=()=>({...spawn("lake"),speed:9});
const close=(a,b)=>assert(Math.abs(a-b)<1e-7,`${a} vs ${b}`);

test("Riders stay seated through 1000 W, lift smoothly above it and hold through a short dip",()=>{
  const p=seat();
  const step=(w,dt=1)=>pedalStroke(p,dt,11,0,88,true,w).stand;
  for(const w of [150,450,620,900,1000])assert.equal(step(w),0);
  const rising=step(1001,.1);
  assert(rising>0&&rising<.5);
  assert(step(2000)>.99);
  assert(step(980,.5)>.99);
  assert(step(1100,.5)>.99);
  const held={...p};
  step(0,0);
  assert.equal(p.stand,held.stand);
  assert.equal(p.sprintHold,held.sprintHold);
  assert(step(250,1)>.99);
  assert(step(250,2)<.01);
  step(1500);
  assert(step(0,1)<.04);
});

test("Climbs alternate short efforts with seated recovery at any refresh rate",()=>{
  const run=(hz,grade)=>{
    const p=seat(),samples=[];
    for(let i=1;i<=hz*170;i++){
      pedalStroke(p,1/hz,5,grade,78,true,300);
      if(i%hz===0)samples.push(p.stand);
    }
    return samples;
  };
  const climb=run(30,.1);
  for(const hz of [60,120,144])run(hz,.1).forEach((v,i)=>close(v,climb[i]));
  assert.equal(climb.filter(v=>v>.5).length,21);
  for(const start of [0,56,112]){
    assert(climb[start+45]<.01);
    assert(climb[start+51]>.99);
    assert(climb[start+55]>.99);
    assert(climb[start+57]<.01);
  }
  const gentle=run(60,.03);
  assert(gentle[51]<.01&&gentle[76]>.99&&gentle[88]<.01);
  assert(run(60,.01).every(v=>v===0));
});

test("Cresting, stopping or freewheeling ends a standing effort. A restart begins seated",()=>{
  for(const [grade,cadence,watts] of [[-.06,80,220],[.12,0,0],[.12,85,0]]){
    const p=seat();
    for(let i=0;i<51;i++)pedalStroke(p,1,4,.12,75,true,280);
    assert(p.stand>.99);
    pedalStroke(p,2,4,grade,cadence,cadence>0,watts);
    assert(p.stand<.01);
    pedalStroke(p,1,4,.12,75,true,280);
    assert(p.stand<.01);
  }
});

test("The recorder and between-tick preview agree on Alta Serra without advancing each other's climb",()=>{
  const st={...spawn("serra"),s:230,speed:3},input={pwr:300,cad:71};
  for(let tick=0;tick<118;tick++){
    const preview={...st};
    advance(preview,.5,input,body);
    advance(st,.5,input,body);
    close(preview.stand,st.stand);
    if(tick===101)assert(st.stand>.99);
    if(tick<96||tick>115)assert(st.stand<.01);
  }
});

test("2000 W reaches the ride from both Bluetooth formats. Reserve only limits simulated power",()=>{
  const view=(...bytes)=>new DataView(Uint8Array.from(bytes).buffer);
  for(const [device,flags] of [["power",0],["trainer",65]]){
    const measured=decodeSensor(device,view(flags,0,0xd0,7));
    assert.equal(measured.pwr,2000);
    const st=ride();
    for(let i=0;i<15;i++)advance(st,1,measured,body);
    close(st.joules,30000);
    assert(st.stand>.99&&st.reserve===0);
  }
  const sim=ride();
  advance(sim,1,{},body,2000);
  close(sim.joules,2000);
  assert(sim.stand>.99);
  for(let i=1;i<16;i++)advance(sim,1,{},body,2000);
  close(sim.joules,20000+16*body.cp);
  assert(sim.stand<.01);
  for(const max of [1200,2000]){
    const command=trainerCommand("erg",2000,{min:0,max,step:5});
    assert.equal(command.target,max);
    assert.deepEqual([...command.bytes],[5,max&255,max>>8]);
  }
});

test("A late meter sample cannot snap the rider upright or drop them onto the saddle in one frame",()=>{
  const r=ride(),p=seat();
  for(const pwr of [2000,0]){
    advance(r,.5,{pwr},body);
    const before=p.stand;
    riderPose(p,1/60,r,false,92,true,pwr);
    assert(Math.abs(p.stand-before)<.16);
    for(let frame=1;frame<60;frame++)riderPose(p,1/60,r,false,92,true,pwr);
    assert(Math.abs(p.stand-r.stand)<.001);
  }
});

test("Standing keeps drag and supplied power steady. Speed alone cannot signal a sprint",()=>{
  const a=ride(),b={...a,stand:1},fast=ride();
  for(const st of [a,b])advance(st,.1,{pwr:400},body);
  close(a.speed,b.speed);
  close(a.joules,b.joules);
  advance(fast,1,{spd:23},body);
  assert(fast.joules>1000 && fast.stand===0);
});

test("A recorded 2000 W sprint survives a virtual ride FIT round trip",()=>{
  const session=newRide(true,Date.now());
  session.world=ride();
  for(let i=0;i<=12;i++){
    const pwr=i>=6&&i<=9?2000:225;
    if(i)session.distance+=advance(session.world,1,{pwr},body);
    appendSample(session,i,{spd:session.world.speed,pwr});
  }
  const activity=asActivity(session,"Test sprint");
  const fit=fitFromActivity(activity,{dist:session.distance,moving:12});
  const [saved]=activityFromFit(fit,"sprint.fit");
  assert(saved.virtual);
  assert.deepEqual(saved.s.pwr.slice(5,11),[225,2000,2000,2000,2000,225]);
});

test("A shared stance animates without telemetry and takes precedence over a local estimate",()=>{
  const r={...ride(),standing:true},p=seat();
  riderPose(p,1,r,false);
  assert(p.stand>.99);
  r.standing=false;
  riderPose(p,2,r,false);
  assert(p.stand<.01);
});
