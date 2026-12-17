import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {intervalAt,quickIntervals,workoutGuide} from "../../../fitness/ride-recorder.js";
import {rideScreen,shareScreen,turnFeedback,workoutLine} from "../../../fitness/astra-club.js";
import {pedalStroke,spawn} from "../../../fitness/alpine-course.js";
import {displayBudget,framePacer,frameQuality} from "../../../fitness/alpine-scene.js";

const steps=[
  {kind:"warmup",name:"Private warm up",note:"Private notes",from:.5,to:.9,secs:120,cad:[85,95]},
  {kind:"work",name:"Hill effort",from:1.1,to:1.1,secs:20},
  {kind:"rest",name:"Easy",from:.4,to:.4,secs:10}
];
function guide(seconds,ftp,scale=100,range){
  return workoutGuide(steps,intervalAt(steps,seconds,ftp,scale),ftp,scale,range);
}

test("The current interval, ramp and preview follow the recorder clock and drop away at the end",()=>{
  const a=guide(60,250);
  assert.deepEqual(a,{kind:"warmup",target:175,end:225,secs:120,left:60,step:1,total:3,unit:"W",
    next:{kind:"work",target:275,secs:20},cad:[85,95],scale:100});
  assert.equal(workoutLine(a),"01:00 · 175 → 225 W · Next 275 W");
  assert.equal(guide(119.9,250).left,1);
  assert.equal(guide(120,250).step,2);
  assert.equal(guide(120,250).left,20);
  assert.equal(workoutLine(guide(149,250)),"00:01 · 100 W · Last interval");
  assert.equal(guide(150,250),null);
  assert.equal(workoutGuide([],null,0),null);
});
test("Intensity, ERG limits and missing FTP use the same targets on both screens",()=>{
  const range={min:110,max:260,step:5};
  const cue=guide(12,251,105,range);
  assert.equal(cue.target,140);
  assert.equal(cue.end,235);
  assert.equal(cue.next.target,260);
  assert.equal(guide(120,251,105,range).next.target,110);
  assert.equal(guide(140,251,105,range).target,110);
  assert.equal(workoutLine(guide(120,null,110)),"00:20 · 121% FTP · Next 44% FTP");
  const custom=quickIntervals({count:2,work:35,recovery:45,intensity:115,easy:55});
  assert.equal(custom[1].kind,"rest");
  assert.equal(custom[2].kind,"work");
  const free=[{kind:"free",secs:90,from:.65,to:.65}],first=intervalAt(free,0,250);
  assert.match(workoutLine(workoutGuide(free,first,250)),/Free ride/);
  assert.match(workoutLine(workoutGuide(free,first,250,100,range)),/165 W/);
});
test("Companion keeps only one interval ahead and never accepts private text or trainer commands",async t=>{
  const {env,sql}=await fixture();t.after(()=>sql.close());
  const call=(action,extra={},owner="alex-internal")=>astra(env,owner,{op:"companion",action,...extra});
  const cue=guide(30,240),st={...spawn("free"),seconds:30,metres:205};
  const snapshot=info=>JSON.parse(JSON.stringify(rideScreen(st,{pwr:183},{turns:true,social:false,sim:false,...info})));
  const frame=snapshot({cue}),current={paths:4,volcano:true};
  assert(!JSON.stringify(frame).includes("Private"));
  const {id}=await call("open",{data:{...frame,cue:{...cue,name:"Private",ftp:250,notes:"Private",
    next:{...cue.next,notes:"Private",next:cue.next}}}});
  assert.deepEqual((await call("read",current)).data,frame);
  const legacy={...frame};delete legacy.volcano;
  assert.deepEqual((await call("read")).data,legacy);
  assert.deepEqual(await call("read",current,"maya-internal"),{});
  assert.deepEqual(await call("read",{},"maya-internal"),{});
  await assert.rejects(call("command",{id,kind:"intensity"}));
  for(const bad of [{unit:"rpm"},{left:125},{step:4},{cad:[120,80]},{scale:150},{target:-1},
      {next:{...cue.next,kind:"unsupported"}},{next:null}]){
    await assert.rejects(call("update",{id,data:{...frame,cue:{...cue,...bad}}}));
  }
  assert.deepEqual((await call("read",current)).data,frame);
  const free=snapshot({});
  await call("update",{id,data:free});
  assert.deepEqual((await call("read",current)).data,free);
  await call("close",{id});
});

test("A target above the panel refresh rate never costs an on-time rider image quality",()=>{
  for(const hz of [59.94,60,75,90,120,144,165,240]){
    for(const target of [0,60,90,120,144,165,240]){
      const measure=displayBudget(target),present=framePacer(target),quality=frameQuality();
      let last=0;
      for(let i=0;i<=hz*12;i++){
        const now=i*1000/hz,budget=measure(now);
        if(!present(now))continue;
        assert.equal(quality.sample(now-last,budget),1,hz+" Hz at "+target+" fps");
        last=now;
      }
    }
  }
});

test("Worker backpressure still reduces resolution on fast displays and recovers",()=>{
  const measure=displayBudget(),quality=frameQuality();
  let last=0,scale=1;
  for(let i=0;i<=1200;i++){
    const now=i*1000/120,budget=measure(now);
    if(i>=40&&i<120&&i%2)continue; // worker still busy on alternate callbacks
    scale=quality.sample(now-last,budget);
    if(i===120)assert(scale<.8);
    last=now;
  }
  assert.equal(scale,1);
});

test("Display timing filters occasional misses and relearns refresh after a monitor change",()=>{
  const measure=displayBudget(165);
  let now=0,budget=measure(now);
  for(let i=0;i<20;i++)budget=measure(now+=i===3?4:i%5===0?16:8);
  assert.equal(budget,8);
  assert.equal(measure(now+=5000),1000/60);
  for(let i=0;i<16;i++)budget=measure(now+=5);
  assert.equal(budget,1000/165);
  for(let i=0;i<16;i++)budget=measure(now+=16);
  assert.equal(budget,16);
});

test("Changes of cadence and the last half-turn into a descent are independent of frame rate",()=>{
  const pose=()=>({rpm:0,spin:0,angle:0,tuck:0,stand:0});
  const step=(p,dt,rpm)=>pedalStroke(p,dt,12,-.06,rpm,rpm>0);
  const reference=pose(),angles=[105,65,0].map(rpm=>step(reference,1,rpm).angle);
  const firstTurn=105/60*(1-(1-Math.exp(-7))/7);
  assert(Math.abs(angles[0]-(firstTurn%1)*2*Math.PI)<1e-9);
  for(const hz of [15,30,60,90,120,144,165,240]){
    const p=pose(),coasting={...pose(),rpm:90,angle:116*Math.PI/180};
    for(const [index,rpm] of [105,65,0].entries()){
      for(let i=0;i<hz;i++){
        step(p,1/hz,rpm);
        step(coasting,1/hz,0);
      }
      assert(Math.abs(p.angle-angles[index])<1e-9);
    }
    // The last few degrees take this rider just past the half-turn.
    assert(Math.cos(coasting.angle)>.999999);
  }
});

test("Companion expires turns after a junction, U-turn or loss of free steering",async t=>{
  const {env,sql}=await fixture();t.after(()=>sql.close());
  const call=(action,extra={})=>astra(env,"alex-internal",{op:"companion",action,...extra});
  const data=rideScreen({...spawn("free"),seconds:4,metres:6},{},{turns:true,social:false,sim:false});
  const turn={kind:"turn",edge:data.edge,dir:data.dir,pick:1};
  for(const change of [{edge:0},{dir:-1},{turns:false}]){
    const {id}=await call("open",{data});
    const {seq}=await call("command",{id,...turn});
    assert.equal((await call("update",{id,data:{...data,...change}})).command,null);
    const status=await call("read");
    assert.equal(status.expired,seq);
    assert.notEqual(status.ack,seq);
    // Expiry must immediately free the slot for another command.
    await call("command",{id,kind:"lap"});
    await call("close",{id});
  }
  const {id}=await call("open",{data});
  const {seq}=await call("command",{id,...turn});
  assert.deepEqual((await call("update",{id,data})).command,turn);
  await call("update",{id,data:{...data,edge:8},ack:seq});
  assert.equal((await call("read")).ack,seq);
});

test("A late acknowledgement from a previous client never promises the wrong turn",()=>{
  const turn={edge:7,dir:1,pick:1};
  assert.equal(turnFeedback(turn,{...turn,turns:true}),"Turn set · Orchard hills");
  assert.equal(turnFeedback(turn,{...turn,turns:true,pick:0}),"Turn changed.");
  assert.equal(turnFeedback(turn,{...turn,edge:8}),"On Orchard hills");
  assert.equal(turnFeedback(turn,{...turn,edge:0}),"Junction passed.");
  assert.equal(turnFeedback(turn,{...turn,dir:-1}),"Direction changed.");
});

test("Astra confirms a turn immediately, but never confirms a turn the rider already passed",async t=>{
  t.mock.timers.enable({apis:["setTimeout"]});
  for(const allowed of [true,false]){
    const frames=[];
    let pick=0;
    const stop=shareScreen(async (op,q)=>{
      if(q.action==="open")return {id:"ride"};
      if(q.action==="update"){
        frames.push([q.data.pick,q.ack]);
        if(frames.length===1)return {seq:1,command:{kind:"turn",pick:2}};
      }
      return {};
    },()=>true,()=>({pick}),cmd=>{
      if(!allowed)return false;
      pick=cmd.pick;
    },()=>{});
    await Promise.resolve();
    t.mock.timers.tick(1150);
    await Promise.resolve();
    t.mock.timers.tick(1);
    await Promise.resolve();
    assert.deepEqual(frames,allowed?[[0,0],[2,1]]:[[0,0]]);
    if(!allowed){
      t.mock.timers.tick(1150);
      await Promise.resolve();
      assert.deepEqual(frames,[[0,0],[0,0]]);
    }
    stop();
  }
});
