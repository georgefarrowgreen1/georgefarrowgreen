import test from "node:test";
import assert from "node:assert/strict";
import {fixture} from "./fixtures/fitness-social.mjs";
import {astra} from "../../../functions/_fit-social.js";
import {intervalAt,quickIntervals,workoutGuide} from "../../../fitness/ride-recorder.js";
import {rideScreen,workoutLine} from "../../../fitness/astra-club.js";
import {spawn} from "../../../fitness/alpine-course.js";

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
  const frame=snapshot({cue});
  assert(!JSON.stringify(frame).includes("Private"));
  const {id}=await call("open",{data:{...frame,cue:{...cue,name:"Private",ftp:250,notes:"Private",
    next:{...cue.next,notes:"Private",next:cue.next}}}});
  assert.deepEqual((await call("read")).data,frame);
  assert.deepEqual(await call("read",{},"maya-internal"),{});
  await assert.rejects(call("command",{id,kind:"intensity"}));
  for(const bad of [{unit:"rpm"},{left:125},{step:4},{cad:[120,80]},{scale:150},{target:-1},
      {next:{...cue.next,kind:"unsupported"}},{next:null}]){
    await assert.rejects(call("update",{id,data:{...frame,cue:{...cue,...bad}}}));
  }
  assert.deepEqual((await call("read")).data,frame);
  const free=snapshot({});
  await call("update",{id,data:free});
  assert.deepEqual((await call("read")).data,free);
  await call("close",{id});
});
